"""The report AI pipeline: classify -> embed -> suggest duplicates -> score priority."""
from __future__ import annotations

import json
import logging
import time
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai import AIPrediction, ReportEmbedding
from app.models.category import IssueCategory
from app.models.report import Report
from app.services.ai.classifier import classify_image, classify_text
from app.services.ai.duplicates import find_candidates
from app.services.ai.embeddings import embed_image, embed_text
from app.services.ai.priority import compute_priority
from app.services.notify import notify
from app.services.settings_service import get_config
from app.services.storage import absolute_path

log = logging.getLogger("civicmind.ai.pipeline")


def _prompts(db: Session) -> dict[str, str]:
    rows = db.execute(select(IssueCategory).where(IssueCategory.is_active.is_(True))).scalars().all()
    return {c.slug: c.clip_prompt for c in rows}


def _category_id(db: Session, slug: str) -> IssueCategory | None:
    return db.execute(select(IssueCategory).where(IssueCategory.slug == slug)).scalars().first()


def ensure_embeddings(db: Session, report: Report, image_path: str | None = None) -> ReportEmbedding:
    """Text embedding (multilingual) + image embedding (CLIP), cached per report."""
    existing = db.execute(select(ReportEmbedding).where(ReportEmbedding.report_id == report.id)).scalars().first()
    text = f"{report.title}. {report.description}"
    text_vector = embed_text(text)
    image_vector = None
    if image_path:
        try:
            image_vector = embed_image(absolute_path(image_path))
        except Exception:  # pragma: no cover - unreadable image should not kill the job
            log.exception("image embedding failed for %s", report.id)
    if existing is None:
        existing = ReportEmbedding(
            report_id=report.id,
            text_model=settings.ai_text_model,
            text_vector=json.dumps(text_vector),
            image_model=settings.ai_image_model if image_vector else None,
            image_vector=json.dumps(image_vector) if image_vector else None,
        )
        db.add(existing)
    else:
        existing.text_model = settings.ai_text_model
        existing.text_vector = json.dumps(text_vector)
        if image_vector:
            existing.image_model = settings.ai_image_model
            existing.image_vector = json.dumps(image_vector)
    db.commit()
    return existing


def process_report(db: Session, report_id: uuid.UUID | str, trigger: str = "upload") -> dict:
    report = db.get(Report, uuid.UUID(str(report_id)))
    if report is None:
        raise ValueError(f"report {report_id} not found")

    ai_cfg = get_config(db, "ai")
    threshold = float(ai_cfg.get("classification_threshold", settings.classification_threshold))
    started = time.perf_counter()

    prediction = AIPrediction(
        report_id=report.id,
        model_name="pending",
        model_version="pending",
        predicted_category=report.category.slug if report.category else "other",
        confidence=0.0,
        processing_status="running",
        threshold=threshold,
    )
    db.add(prediction)
    db.commit()

    image = report.images[0] if report.images else None
    prompts = _prompts(db)

    try:
        if image is not None:
            result = classify_image(absolute_path(image.storage_path), prompts)
        else:
            result = classify_text(f"{report.title}. {report.description}", prompts)

        prediction.model_name = result["model_name"]
        prediction.model_version = result["model_version"]
        prediction.predicted_category = result["predicted_category"]
        prediction.confidence = result["confidence"]
        prediction.all_scores = json.dumps(result["scores"], ensure_ascii=False)
        prediction.processing_status = "completed"
        prediction.latency_ms = result["latency_ms"]
        prediction.requires_review = result["confidence"] < threshold

        ensure_embeddings(db, report, image.storage_path if image else None)

        duplicates = find_candidates(db, report)

        priority_cfg = get_config(db, "priority")
        base_severity = report.category.base_severity if report.category else 3.0
        breakdown = compute_priority(db, report, base_severity=base_severity, cfg=priority_cfg)
        report.priority_score = breakdown["score"]
        report.priority_breakdown = json.dumps(breakdown, ensure_ascii=False)
        report.ai_review_required = prediction.requires_review
        report.updated_at = datetime.now(timezone.utc)
        db.commit()

        notify(
            db,
            user_id=report.user_id,
            report_id=report.id,
            type="ai_processed",
            title_ar="تم تحليل بلاغك",
            title_en="Your report was analysed",
            body_ar=(
                f"تم تصنيف بلاغ {report.reference} على أنه «{prediction.predicted_category}» "
                f"بثقة {prediction.confidence:.0%}. عدد البلاغات المشابهة المقترحة: {len(duplicates)}."
            ),
            body_en=(
                f"Report {report.reference} was classified as \"{prediction.predicted_category}\" "
                f"with {prediction.confidence:.0%} confidence. Suggested duplicates: {len(duplicates)}."
            ),
        )

        return {
            "report_id": str(report.id),
            "prediction_id": str(prediction.id),
            "predicted_category": prediction.predicted_category,
            "confidence": prediction.confidence,
            "requires_review": prediction.requires_review,
            "duplicates": len(duplicates),
            "priority_score": report.priority_score,
            "duration_ms": int((time.perf_counter() - started) * 1000),
        }
    except Exception as exc:
        prediction.processing_status = "failed"
        prediction.error_message = str(exc)[:2000]
        db.commit()
        raise
