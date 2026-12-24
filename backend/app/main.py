"""CivicMind API entrypoint."""
from __future__ import annotations

import logging
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.v1 import api_router
from app.core.config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("civicmind")

app = FastAPI(
    title="CivicMind API",
    description=(
        "Bilingual civic intelligence platform for pilot cities.\n\n"
        "Citizens report urban problems, AI classifies photos, suggests duplicates and clusters reports, "
        "reviewers verify, administrators read analytics and ask the data analyst questions."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/api/v1/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_buckets: dict[str, deque] = defaultdict(deque)
AUTH_PATHS = ("/api/v1/auth/login", "/api/v1/auth/register")


@app.middleware("http")
async def rate_limit_and_headers(request: Request, call_next):
    started = time.perf_counter()
    client = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
        request.client.host if request.client else "anonymous"
    )
    limit = settings.auth_rate_limit_per_minute if request.url.path in AUTH_PATHS else settings.rate_limit_per_minute
    key = f"{client}:{'auth' if request.url.path in AUTH_PATHS else 'api'}"
    window = _buckets[key]
    now = time.monotonic()
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= limit:
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please slow down."},
            headers={"Retry-After": "60"},
        )
    window.append(now)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Process-Time-Ms"] = f"{(time.perf_counter() - started) * 1000:.1f}"
    return response


app.mount(settings.media_url, StaticFiles(directory=str(settings.storage_dir)), name="media")
app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/api/v1", include_in_schema=False)
def api_root():
    return {"service": "CivicMind API", "version": "1.0.0", "docs": "/docs", "prefix": settings.api_prefix}


@app.get("/", include_in_schema=False)
def root():
    return {"service": "CivicMind API", "docs": "/docs", "health": "/api/v1/health"}


@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})
