#!/bin/sh
set -u

PRISMA="pnpm exec prisma"
LOG=/tmp/migrate.log
MAX_ATTEMPTS="${MIGRATE_MAX_ATTEMPTS:-5}"

if ! DATABASE_URL_RESOLVED=$(node <<'NODE'
const raw = (process.env.DATABASE_URL || '').trim();
const isPlaceholder =
  raw === '' ||
  raw.includes('USER:PASSWORD@HOST') ||
  raw.includes('@HOST:PORT') ||
  raw.includes('HOST:PORT/DATABASE');

let url = raw;
if (isPlaceholder) {
  if (raw !== '') {
    process.stderr.write(
      'DATABASE_URL matches the .env.example placeholder; building it from POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB instead.\n',
    );
  }
  const user = encodeURIComponent(process.env.POSTGRES_USER || 'postgres');
  const password = encodeURIComponent(process.env.POSTGRES_PASSWORD || 'postgres');
  const host = process.env.POSTGRES_HOST || 'db';
  const port = process.env.POSTGRES_INTERNAL_PORT || '5432';
  const database = encodeURIComponent(process.env.POSTGRES_DB || 'tovy');
  url = `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

try {
  const parsed = new URL(url);
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(`unsupported protocol "${parsed.protocol}" (expected postgresql:// or postgres://)`);
  }
  if (!parsed.hostname) throw new Error('missing hostname');
  if (!parsed.username) throw new Error('missing username');
} catch (err) {
  process.stderr.write(`\nInvalid DATABASE_URL: ${err.message}\n`);
  process.stderr.write('Expected format: postgresql://USER:PASSWORD@HOST:5432/DATABASE\n');
  process.stderr.write('Common causes:\n');
  process.stderr.write(
    '  - Leaving a placeholder URL (e.g. postgresql://USER:PASSWORD@HOST:PORT/DATABASE) in .env. Leave DATABASE_URL commented out or blank to use the Compose database.\n',
  );
  process.stderr.write(
    '  - Unencoded special characters in the password (/ @ : # ?). Either leave DATABASE_URL blank and set POSTGRES_PASSWORD (encoded automatically), or percent-encode them (e.g. @ -> %40, / -> %2F, : -> %3A, # -> %23).\n\n',
  );
  process.exit(1);
}

process.stdout.write(url);
NODE
); then
  exit 1
fi
export DATABASE_URL="$DATABASE_URL_RESOLVED"

if [ -n "${BASELINE_BEFORE:-}" ]; then
  for d in prisma/migrations/*/; do
    n=$(basename "$d")
    if expr "$n" \< "$BASELINE_BEFORE" > /dev/null; then
      $PRISMA migrate resolve --applied "$n" > /dev/null 2>&1 || true
    fi
  done
fi

attempt=1
last_failed=""
while [ "$attempt" -le "$MAX_ATTEMPTS" ]; do
  if $PRISMA migrate deploy > "$LOG" 2>&1; then
    cat "$LOG"
    exec "$@"
  fi
  cat "$LOG"

  failed=$(sed -n 's/.*The `\([^`]*\)` migration started.*/\1/p' "$LOG" | head -1)
  if [ -z "$failed" ]; then
    failed=$(sed -n 's/^Migration name: \(.*\)$/\1/p' "$LOG" | head -1)
  fi

  if [ -z "$failed" ]; then
    echo "Migration failed for a reason that can't be auto-resolved. Exiting."
    if grep -q "P1013" "$LOG"; then
      echo "Hint: Prisma rejected DATABASE_URL (P1013). Check the host and port (e.g. db:5432) and percent-encode special characters in the password."
    elif grep -q "P1000" "$LOG"; then
      echo "Hint: Database authentication failed (P1000). Check that POSTGRES_USER / POSTGRES_PASSWORD match the database (or update DATABASE_URL)."
    elif grep -q "P1001" "$LOG"; then
      echo "Hint: Cannot reach the database server (P1001). For the bundled Compose database the host must be 'db' and port '5432' (not localhost or POSTGRES_PORT), and the db container must be healthy."
    elif grep -q "P1003" "$LOG"; then
      echo "Hint: The database does not exist (P1003). Check POSTGRES_DB / the database name in DATABASE_URL."
    fi
    exit 1
  fi

  if [ "$failed" = "$last_failed" ]; then
    echo "Migration $failed failed again after retry. Fix it manually. Exiting."
    exit 1
  fi
  last_failed="$failed"

  echo ">> Clearing failed migration: $failed"
  $PRISMA migrate resolve --rolled-back "$failed" || true

  if [ "${MARK_FAILED_APPLIED:-false}" = "true" ]; then
    echo ">> Marking $failed as applied"
    $PRISMA migrate resolve --applied "$failed" || true
  fi

  attempt=$((attempt + 1))
done

echo "Gave up after $MAX_ATTEMPTS attempts."
exit 1
