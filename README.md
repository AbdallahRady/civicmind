# CivicMind — bilingual civic intelligence platform

Citizens photograph urban problems and drop a pin. CivicMind classifies the photo,
finds likely duplicates, clusters reports geographically, gives every report an
explainable priority, and lets administrators ask questions that are answered only
from real SQL results.

Pilot city: **Minya, Egypt** (`المنيا`). Full Arabic/English UI with RTL.

---

## 0. Live deployment (what is actually running)

The public site at <https://abdallahrady.github.io/civicmind/> is the **live** app:

| Page | URL |
| --- | --- |
| Landing | `/civicmind/` |
| Citizen report form | `/civicmind/report.html` |
| Officials dashboard | `/civicmind/officials.html` |
| Static demo archive (read-only, baked data) | `/civicmind/demo/` |

Backend: Supabase project `civicmind` (Postgres + Storage + Auth + one Edge Function).
`supabase/schema.sql` is the whole database (tables, RLS, buckets), and
`supabase/functions/submit-report/index.ts` is the intake function that does
photo upload -> insert -> AI classify -> duplicate check -> priority -> routing.

The AI pipeline in the live app replaces the local CLIP/sentence-transformers
stack with a vision LLM call (OpenRouter), because serverless cannot host torch.
Everything else (priority formula, duplicate blend, routing table) is the same
logic as `backend/app/services/ai/`.


---

## 1. Quick start (Docker)

```bash
cp .env.example .env          # set SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build
```

| Service | URL |
| --- | --- |
| Web app | http://localhost:8080 |
| API docs (OpenAPI) | http://localhost:8000/docs |
| API base | http://localhost:8000/api/v1 |

On first boot the backend runs `alembic upgrade head` and seeds the pilot city
(216 reports, six categories, review history, duplicate suggestions). Seeding is
idempotent: it does nothing if reports already exist.

The seed photos are not committed. Fetch them once before the first seed:

```bash
python3 scripts/fetch_seed_assets.py     # ~18 CC-licensed photos from Wikimedia Commons
```

Without them the seed still runs and creates the same reports, just without photos.

**Demo accounts**

| Role | Email | Password |
| --- | --- | --- |
| Citizen | `citizen@civicmind.gov.eg` | `Citizen123!` |
| Reviewer | `hazem.elsayed@civicmind.gov.eg` | `Reviewer123!` |
| Administrator | `admin@civicmind.gov.eg` | `Admin123!` |

Services in the compose stack: `db` (postgis/postgis:16-3.4), `redis`, `backend`
(FastAPI + migrations + seed), `ai-worker` (RQ worker), `frontend` (nginx serving
the built SPA and proxying `/api` and `/media`).

### Run without Docker

Where Docker is not available, the same code runs natively (SQLite instead of
PostGIS, in-process AI worker instead of RQ):

```bash
./scripts/run-local.sh
```

This creates `~/.civicmind/civicmind.db`, runs migrations, seeds, builds the SPA and
serves it with `vite preview`. Set `SEED=false` to skip seeding, `REPORTS=120` to
seed fewer reports, `CIVICMIND_DATA=/path` to move the data directory.

> Keep the SQLite file on a local filesystem. WAL mode is disabled deliberately
> because network/FUSE mounts do not support it.

---

## 2. Architecture

```
frontend/            React 18 + TypeScript + Vite + Tailwind, Leaflet, Recharts
  src/pages/public   landing, about, how it works, login, register
  src/pages/citizen  overview, submit, my reports, report detail, notifications, settings
  src/pages/reviewer review queue, report detail (AI + duplicates), review history
  src/pages/admin    overview, city map, reports, AI intelligence, patterns,
                     analytics + analyst, users, settings, audit
backend/
  app/api/v1/        auth, reports, ai, analytics, admin, notifications, meta
  app/models/        SQLAlchemy 2.0 models (UUID keys, PostGIS types)
  app/services/      storage, geo, audit, notifications, review, settings
  app/services/ai/   CLIP classifier, embeddings, duplicates, DBSCAN, priority, analyst
  app/worker.py      RQ worker entrypoint
  alembic/           migrations (PostGIS extension + GiST indexes on PostgreSQL)
  app/seed/          Minya pilot seed
scripts/             run-local.sh, demo_scenario.py, capture_screenshots.py
```

Request flow for a new report:

1. `POST /reports` validates input, assigns a reference (`MIN-2026-00042`), computes
   an initial priority and enqueues an AI job.
2. `POST /reports/{id}/images` validates the image (magic bytes, size, dimensions),
   re-encodes it with Pillow (strips EXIF/GPS) and enqueues the full pipeline.
3. The worker (RQ or the inline pool) classifies the photo with CLIP, builds text and
   image embeddings, scores duplicate candidates, recomputes priority, notifies the
   citizen and records everything in `ai_predictions`, `report_embeddings`,
   `report_similarities` and `ai_jobs`.
4. Reviewers correct the category, accept or reject duplicate suggestions, verify,
   and move the report through `verified → in_progress → resolved`.

### Data model

`users`, `cities`, `issue_categories`, `reports`, `report_images`, `ai_predictions`,
`report_similarities`, `report_embeddings`, `ai_jobs`, `review_actions`,
`analyst_queries`, `audit_logs`, `notification_records`, `app_settings`,
`token_blocklist`.

`reports.location` is `geography(Point,4326)` on PostgreSQL with a GiST index;
`cities.boundary` is `geometry(Polygon,4326)`. On SQLite both degrade to WKT text
(`app/db/types.py`), which is what makes the no-Docker path possible.

---

## 3. API (`/api/v1`)

* **auth** — `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`
* **reports** — `POST /reports`, `GET /reports` (filters: status, category, district, search,
  days, bbox, min_priority, review_required, mine, sort, pagination), `GET /reports/{id}`,
  `PATCH /reports/{id}`, `DELETE /reports/{id}`, `POST /reports/{id}/images`,
  `GET /reports/{id}/similar`, `POST /reports/{id}/review`
* **ai** — `POST /ai/classify`, `POST /ai/similarity`, `GET /ai/jobs/{id}`,
  `GET /ai/jobs`, `POST /ai/jobs/{id}/retry`, `GET /ai/predictions/{id}`, `GET /ai/models`
* **analytics** — `GET /analytics/overview`, `/categories`, `/regions`, `/trends`,
  `/clusters`, `POST /analytics/ask`
* **admin** — `GET /admin/users`, `PATCH /admin/users/{id}`, `GET /admin/reports`,
  `PATCH /admin/reports/{id}/status`, `POST /admin/reports/{id}/review`,
  `GET /admin/reviews`, `GET /admin/audit`, `GET|PATCH /admin/settings[/{key}]`,
  `GET /admin/categories`, `PATCH /admin/categories/{id}`, `GET /admin/ai/summary`,
  `GET /admin/cities`, `PATCH /admin/cities/{id}`, `POST /admin/reports/{id}/reprocess`
* **meta** — `GET /health`, `/categories`, `/cities`, `/districts`, `/public/stats`, `/config`

Interactive docs: `/docs`.

---

## 4. The AI layer

| Piece | Implementation |
| --- | --- |
| Image classification | Zero-shot CLIP (`open_clip` MobileCLIP2-S0) over the six category prompts stored on `issue_categories.clip_prompt`. No training. Predictions below the threshold are flagged `requires_review`. |
| Text understanding | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, so Arabic and English descriptions compare in one space. |
| Image similarity | CLIP image embeddings + cosine similarity. |
| Duplicate detection | Weighted blend of geo distance, text cosine, image cosine, category match and time gap (`app_settings.duplicates`). Returns suggestions only; merging always requires a reviewer decision. |
| Spatial clustering | DBSCAN over lat/lon (haversine), optional category/status/district/time filters, returns cluster id, count, centre, radius, category mix and a hotspot score. |
| Priority | `0.35 × severity + 0.25 × frequency + 0.20 × affected area + 0.20 × recency`, all normalised to 0–1, weights editable in admin settings, full breakdown stored per report. |
| Analyst | Question → intent + entities → SQL against the live database → facts → bilingual sentence templates. An optional OpenAI-compatible LLM may only rephrase; its output is rejected if it contains a number that is not in the retrieved facts. Without an LLM it returns the deterministic factual summary. Every answer returns the queries used. |

### Configuring the AI worker (local vs remote inference)

Everything is environment-driven:

```bash
AI_IMAGE_MODEL=MobileCLIP2-S0          # any open_clip model name
AI_IMAGE_PRETRAINED=dfndr2b            # open_clip pretrained tag
AI_TEXT_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
AI_DEVICE=cpu                          # cpu or cuda
AI_MODEL_DIR=/models/hf                # cache directory (mounted as hf_cache)
CLASSIFICATION_THRESHOLD=0.45          # below this a human must review
```

* **Local inference** — the defaults. Models download on first use (the Dockerfile
  pre-downloads them at build time) and are cached in the `hf_cache` volume.
* **Remote inference** — point the same variables at a model server by setting
  `AI_MODEL_DIR` to a mounted/network path, or run the worker on a GPU host with
  `AI_DEVICE=cuda` and only that host mounting `media_data` and the database.
* **Analyst LLM** — set `ANALYST_LLM_BASE_URL`, `ANALYST_LLM_API_KEY`,
  `ANALYST_LLM_MODEL` to any OpenAI-compatible endpoint. Leave blank to keep the
  purely deterministic, SQL-grounded answers.
* **Scale the workers** — `docker compose up --scale ai-worker=3`. Jobs are stored in
  `ai_jobs` with attempts, errors and timings, so they are observable and retryable
  (`POST /ai/jobs/{id}/retry`).

Models are only loaded inside the worker process; the API never loads them, so a
model download can never block a request.

---

## 5. Security and privacy

* Passwords hashed with bcrypt (PBKDF2-SHA256 fallback), JWT access tokens with a
  server-side revocation list on logout.
* Role-based access control: citizen / reviewer / administrator, enforced per route.
* Pydantic validation on every request body; upload validation by magic bytes, size
  and dimensions, then re-encoding (EXIF and GPS metadata are dropped).
* Per-IP rate limiting (separate, tighter budget for login/register).
* Audit log for authentication, report lifecycle, review decisions, admin changes.
* Public views never expose citizen contact details, and coordinates are fuzzed
  within `PUBLIC_LOCATION_FUZZ_M` metres (default 120) unless the viewer is the
  owner, a reviewer or an administrator.

---

## 6. Demonstration scenario

With the stack running:

```bash
python3 scripts/demo_scenario.py --base http://localhost:8000/api/v1
```

It submits a photo report as a citizen, waits for the AI job, prints the
classification and duplicate candidates, shows the DBSCAN cluster the new report
joined, has a reviewer verify it, moves it to `in_progress`, and asks the analyst
three questions (English and Arabic). The full transcript is written to
`docs/demo-run.json`.

Screenshots: `python3 scripts/capture_screenshots.py` (needs a working headless
Chrome; see `docs/screenshots/`).

---

## 7. Cloud deployment notes

* Use a managed PostgreSQL with PostGIS (e.g. Cloud SQL, RDS, Supabase) and a
  managed Redis; set `DATABASE_URL` and `REDIS_URL` accordingly.
* Build and push the two images (`backend/`, `frontend/`) to your registry; run the
  backend behind TLS (ALB/nginx/Cloud Run) and the frontend as static hosting plus a
  proxy for `/api` and `/media`, or keep the nginx image.
* Store uploads on a persistent volume or swap `app/services/storage.py` for object
  storage; `STORAGE_DIR` is the only coupling.
* Run migrations as a release step (`alembic upgrade head`), keep `SEED_ON_START=false`
  in production, and set a strong `SECRET_KEY`.
* Scale `ai-worker` horizontally; the API is stateless apart from uploads and the DB.

---

## 8. What is fetched, not committed

The repository contains source, configuration and the seed's metadata only. Nothing
sensitive and no large binaries are committed (see `.gitignore`):

| Asset | How it arrives |
| --- | --- |
| Seed photos (18 JPEGs) | `scripts/fetch_seed_assets.py`, from Wikimedia Commons per `backend/seed_assets/manifest.json` (CC licences, attribution recorded) |
| CLIP weights (`MobileCLIP2-S0`) | Downloaded by `open_clip` on first use, or at image build time; cached in the `hf_cache` volume |
| Multilingual text model | Downloaded by `sentence-transformers` the same way |
| Uploaded report images, SQLite file, logs | Created at runtime under `data/` or `~/.civicmind/` |
| `.env` | Created from `.env.example` on the machine that runs it |

## 9. Verification status

* Migrations, seed, the full API surface and the demonstration scenario were executed
  and passed against a live server (SQLite + inline worker) in the build environment;
  see `docs/demo-run.json`.
* `docker compose up` was **not** executed in the build environment because Docker is
  not available there. The compose file, Dockerfiles, entrypoint and nginx config are
  provided and follow the same environment contract used by the tested native runner.
* The screenshots in `docs/screenshots/` were captured from the running stack by a
  real browser session (the cloud browser), signed in as the administrator: the city
  map with DBSCAN clusters, the report detail with the AI classification and priority
  breakdown, the duplicate candidates with their component scores, the analytics page
  with a grounded analyst answer, the admin overview, and the review queue in Arabic
  (RTL). `scripts/capture_screenshots.py` reproduces them on any machine with Chrome.

---

## 10. Seed photo attribution

Seed photos come from Wikimedia Commons (CC licences) and were re-encoded per report.
The per-file title, author and licence are recorded in `backend/seed_assets/manifest.json`.
