#!/usr/bin/env bash
set -euo pipefail

if [ "${SKIP_MIGRATIONS:-false}" != "true" ]; then
  echo "Running database migrations"
  alembic upgrade head
fi

if [ "${SEED_ON_START:-false}" = "true" ]; then
  echo "Ensuring pilot city seed data"
  python -m app.seed || true
fi

exec "$@"
