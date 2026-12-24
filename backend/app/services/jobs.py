"""AI job queue.

Two interchangeable backends, selected by configuration:
  * Redis + RQ (`REDIS_URL` set) for docker-compose and cloud deployments.
  * An inline thread pool when no Redis is reachable, so a laptop demo still gets
    asynchronous, retryable AI work without a queue server.
The `ai_jobs` table is the source of truth for status in both cases.
"""
from __future__ import annotations

import json
import logging
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import session_scope
from app.models.ai import AIJob
from app.services.ai.pipeline import process_report

log = logging.getLogger("civicmind.jobs")

_executor = ThreadPoolExecutor(max_workers=int(os.environ.get("INLINE_AI_WORKERS", "2")), thread_name_prefix="ai-worker")


def _redis_available() -> bool:
    if not settings.redis_url:
        return False
    try:
        import redis

        client = redis.Redis.from_url(settings.redis_url, socket_connect_timeout=1, socket_timeout=1)
        return bool(client.ping())
    except Exception:
        return False


def create_job(db: Session, job_type: str, report_id=None, payload: dict | None = None) -> AIJob:
    job = AIJob(
        type=job_type,
        report_id=report_id,
        status="pending",
        max_attempts=settings.ai_job_max_attempts,
        payload=json.dumps(payload or {}, ensure_ascii=False),
    )
    db.add(job)
    db.commit()
    return job


def enqueue(db: Session, job: AIJob) -> AIJob:
    """Hand the job to RQ when Redis is available, otherwise to the inline pool."""
    if _redis_available():
        try:
            import redis
            from rq import Queue, Retry

            queue = Queue(settings.ai_queue_name, connection=redis.Redis.from_url(settings.redis_url))
            from app.worker import run_job_entrypoint

            queue.enqueue(
                run_job_entrypoint,
                str(job.id),
                job_id=f"civicmind-{job.id}",
                job_timeout=900,
                retry=Retry(max=job.max_attempts - 1, interval=[5, 30]),
                result_ttl=3600,
            )
            job.payload = json.dumps({**(json.loads(job.payload or "{}")), "backend": "rq"}, ensure_ascii=False)
            db.commit()
            return job
        except Exception:
            log.exception("RQ enqueue failed, falling back to inline worker")

    job.payload = json.dumps({**(json.loads(job.payload or "{}")), "backend": "inline"}, ensure_ascii=False)
    db.commit()
    _executor.submit(run_job, str(job.id))
    return job


def enqueue_report_pipeline(db: Session, report_id, job_type: str = "classify_report") -> AIJob:
    job = create_job(db, job_type, report_id=report_id, payload={"trigger": "api"})
    return enqueue(db, job)


def _execute(job: AIJob, db: Session) -> dict:
    if job.type in {"classify_report", "similarity", "priority"}:
        if job.report_id is None:
            raise ValueError("report_id required")
        return process_report(db, job.report_id)
    raise ValueError(f"unknown job type {job.type}")


def run_job(job_id: str) -> dict:
    """Run a job with bounded retries. Safe to call from RQ or the inline pool."""
    for attempt in range(1, settings.ai_job_max_attempts + 1):
        with session_scope() as db:
            job = db.get(AIJob, uuid.UUID(str(job_id)))
            if job is None:
                return {"error": "job not found"}
            if job.status == "succeeded":
                return json.loads(job.result or "{}")
            job.status = "running"
            job.attempts = attempt
            job.started_at = datetime.now(timezone.utc)
            db.commit()
            started = time.perf_counter()
            try:
                result = _execute(job, db)
                job.status = "succeeded"
                job.result = json.dumps(result, ensure_ascii=False, default=str)
                job.error = None
                job.finished_at = datetime.now(timezone.utc)
                job.duration_ms = int((time.perf_counter() - started) * 1000)
                db.commit()
                return result
            except Exception as exc:
                log.exception("AI job %s failed on attempt %s", job_id, attempt)
                job.status = "failed" if attempt >= job.max_attempts else "retrying"
                job.error = f"{type(exc).__name__}: {exc}"[:2000]
                job.finished_at = datetime.now(timezone.utc)
                job.duration_ms = int((time.perf_counter() - started) * 1000)
                db.commit()
                if attempt >= job.max_attempts:
                    return {"error": job.error}
        time.sleep(min(2 ** attempt, 8))
    return {"error": "exhausted"}
