#!/bin/sh
set -e

if [ -n "$BASELINE_BEFORE" ]; then
  for d in prisma/migrations/*/; do
    n=$(basename "$d")
    if expr "$n" \< "$BASELINE_BEFORE" > /dev/null; then
      npx prisma migrate resolve --applied "$n" || true
    fi
  done
fi

npx prisma migrate deploy
exec "$@"
