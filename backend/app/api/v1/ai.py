from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_staff
from app.api.serializers import prediction_dict
from app.db.session import get_db
from app.models.ai import AIJob, AIPrediction
from app.models.report import Report
from app.models.user import User
from app.schemas.ai import ClassifyRequest, SimilarityRequest
from app.services.ai.duplicates import find_candidates
from app.services.ai.runtime import status as runtime_status
from app.services.audit import record_audit
from app.services.jobs import create_job, enqueue, enqueue_report_pipeline
from app.services.settings_service import get_config

router = APIRouter()


def job_dict(job: AIJob) -> dict:
    return {
        "id": str(job.id),
        "type": job.type,
        "report_id": str(job.report_id) if job.report_id else None,
        "status": job.status,
        "attempts": job.attempts,
        "max_attempts": job.max_attempts,
        "result": json.loads(job.result) if job.result else None,
        "error": job.error,
        "created_at": job.created_at.isoformat(),
        "started_at": job.started_at.isoformat() if job.started_at else None,
        "finished_at": job.finished_at.isoformat() if job.finished_at else None,
        "duration_ms": job.duration_ms,
    }


@router.post("/classify")
def classify(
    payload: ClassifyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.get(Report, uuid.UUID(payload.report_id))
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    if user.role == "citizen" and report.user_id != user.id:
        raise HTTPException(status_code=403, detail="You can only classify your own reports")

    if not payload.force:
        latest = db.execute(
            select(AIPrediction)
            .where(AIPrediction.report_id == report.id, AIPrediction.processing_status == "completed")
            .order_by(AIPrediction.created_at.desc())
        ).scalars().first()
        if latest is not None:
            return {"job": None, "prediction": prediction_dict(latest), "reused": True}

    job = enqueue_report_pipeline(db, report.id)
    record_audit(db, action="ai.classify_requested", entity_type="report", entity_id=report.id,
                 actor_id=user.id, actor_role=user.role, details={"job_id": str(job.id)})
    return {"job": job_dict(job), "prediction": None, "reused": False}


@router.post("/similarity")
def similarity(
    payload: SimilarityRequest,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    report = db.get(Report, uuid.UUID(payload.report_id))
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    candidates = find_candidates(db, report, persist=payload.persist)
    return {"items": candidates, "config": get_config(db, "duplicates")}


@router.get("/jobs/{job_id}")
def get_job(job_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.get(AIJob, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job_dict(job)


@router.get("/jobs")
def list_jobs(limit: int = Query(20, ge=1, le=100), user: User = Depends(require_staff),
              db: Session = Depends(get_db)):
    rows = db.execute(select(AIJob).order_by(AIJob.created_at.desc()).limit(limit)).scalars().all()
    return {"items": [job_dict(j) for j in rows]}


@router.post("/jobs/{job_id}/retry")
def retry_job(job_id: uuid.UUID, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    job = db.get(AIJob, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    job.status = "pending"
    job.attempts = 0
    job.error = None
    db.commit()
    enqueue(db, job)
    return job_dict(job)


@router.get("/predictions/{prediction_id}")
def get_prediction(prediction_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prediction = db.get(AIPrediction, prediction_id)
    if prediction is None:
        raise HTTPException(status_code=404, detail="Prediction not found")
    report = db.get(Report, prediction.report_id)
    if user.role == "citizen" and (report is None or report.user_id != user.id):
        raise HTTPException(status_code=403, detail="Not allowed")
    return prediction_dict(prediction)


@router.get("/models")
def models(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    cfg = get_config(db, "ai")
    return {
        "config": cfg,
        "runtime": runtime_status(),
        "threshold": cfg.get("classification_threshold"),
        "categories": [
            {"slug": c.slug, "name_en": c.name_en, "name_ar": c.name_ar, "clip_prompt": c.clip_prompt}
            for c in db.execute(select(__import__("app.models.category", fromlist=["IssueCategory"]).IssueCategory)).scalars().all()
        ],
    }
