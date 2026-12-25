# Developer runbook (build environment notes)

These are the exact steps used to run the stack in the sandbox where Docker is not
available. Useful for reproducing the demo on any machine without Docker.

```bash
# 1. Backend (SQLite on local disk — never on a network/FUSE mount, WAL is disabled)
cd backend
export PYTHONPATH=$PWD
export DATABASE_URL=sqlite:////tmp/civicmind.db      # or ~/.civicmind/civicmind.db
export STORAGE_DIR=/tmp/uploads
python3 -m alembic upgrade head
python3 -m app.seed --reset --reports 210            # ~4 min, runs CLIP over every photo
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# 2. Frontend
cd frontend
npm install && npm run build
npx vite preview --host 0.0.0.0 --port 4173           # proxies /api and /media to :8000

# 3. Demonstration scenario
python3 scripts/demo_scenario.py --base http://127.0.0.1:8000/api/v1

# 4. Screenshots (needs a working headless Chrome)
python3 scripts/capture_screenshots.py
```

If the seed was already run, copy the database to local disk instead of reseeding:

```bash
cp /workspace/civicmind/data/civicmind.db /tmp/civicmind.db
cp -r /workspace/civicmind/data/uploads /tmp/uploads
```

## Environment findings

* Docker is not installed in the build sandbox (no docker/podman, no root), so the
  compose stack was authored but not executed there.
* SQLite on the workspace volume (network/FUSE mount) fails with `disk I/O error`
  and can crash the process when WAL is enabled. `app/db/session.py` therefore uses
  the rollback journal (`journal_mode=DELETE`), and demo databases live on local disk.
* Google Chrome hangs on launch in the sandbox (dbus errors then a hard hang), and
  the Playwright chromium download does not complete, so browser screenshots could
  not be produced there. The capture script is ready for any environment with Chrome.
