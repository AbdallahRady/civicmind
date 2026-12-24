"""RQ worker entrypoint: `python -m app.worker`."""
from __future__ import annotations

import logging
import sys

from app.core.config import settings
from app.services.jobs import run_job


def run_job_entrypoint(job_id: str) -> dict:
    return run_job(job_id)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    if not settings.redis_url:
        print("REDIS_URL is not set; the inline worker inside the API handles jobs instead.")
        return 0
    import redis
    from rq import Queue, Worker

    connection = redis.Redis.from_url(settings.redis_url)
    queues = [Queue(settings.ai_queue_name, connection=connection)]
    worker = Worker(queues, connection=connection)
    print(f"AI worker listening on {settings.ai_queue_name}")
    worker.work(with_scheduler=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
