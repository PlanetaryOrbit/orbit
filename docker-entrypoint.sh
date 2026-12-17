#!/bin/sh
set -u

PRISMA="pnpm exec prisma"
LOG=/tmp/migrate.log
MAX_ATTEMPTS="${MIGRATE_MAX_ATTEMPTS:-5}"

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
