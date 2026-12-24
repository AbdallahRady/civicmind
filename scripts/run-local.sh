#!/usr/bin/env bash
# Run the whole stack without Docker (SQLite + inline AI worker + built frontend).
# Useful on machines where Docker is unavailable. PostgreSQL/PostGIS and Redis are
# still what docker-compose uses; this path exists for demos and CI.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${CIVICMIND_DATA:-${HOME}/.civicmind}"
mkdir -p "$DATA_DIR/uploads" "$ROOT/logs"

export PYTHONPATH="$ROOT/backend"
export DATABASE_URL="sqlite:///${DATA_DIR}/civicmind.db"
export STORAGE_DIR="$DATA_DIR/uploads"

cd "$ROOT/backend"
python3 -m alembic upgrade head
if [ "${SEED:-true}" = "true" ]; then
  python3 -m app.seed --reports "${REPORTS:-210}"
fi

python3 -m uvicorn app.main:app --host 0.0.0.0 --port "${API_PORT:-8000}" &
API_PID=$!

cd "$ROOT/frontend"
[ -d node_modules ] || npm install --no-audit --no-fund
npm run build
VITE_PROXY_TARGET="http://127.0.0.1:${API_PORT:-8000}" npx vite preview --host 0.0.0.0 --port "${WEB_PORT:-4173}" &
WEB_PID=$!

trap 'kill $API_PID $WEB_PID 2>/dev/null || true' INT TERM
echo "API:  http://localhost:${API_PORT:-8000}/docs"
echo "Web:  http://localhost:${WEB_PORT:-4173}"
wait
