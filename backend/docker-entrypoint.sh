#!/usr/bin/env bash
set -euo pipefail

# Seed the mounted model cache from the copy baked into the image (first run only).
if [ -d /opt/hf-cache ] && [ -n "${HF_HOME:-}" ] && [ "$HF_HOME" != "/opt/hf-cache" ]; then
  mkdir -p "$HF_HOME"
  if [ -z "$(ls -A "$HF_HOME" 2>/dev/null)" ]; then
    echo "Seeding model cache into $HF_HOME"
    cp -r /opt/hf-cache/. "$HF_HOME"/ || true
  fi
fi

if [ "${SKIP_MIGRATIONS:-false}" != "true" ]; then
  echo "Running database migrations"
  alembic upgrade head
fi

if [ "${SEED_ON_START:-false}" = "true" ]; then
  echo "Ensuring pilot city seed data"
  python -m app.seed || true
fi

exec "$@"
