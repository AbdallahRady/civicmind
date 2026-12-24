"""Reviewer decisions: status changes, category correction, duplicate confirmation, priority tuning."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ai import ReportSimilarity
from app.models.category import IssueCategory
from app.models.report import STATUS_TRANSITIONS, Report
from app.models.review import ReviewAction
from app.models.user import User
from app.schemas.report import ReviewDecisionRequest
from app.services.ai.priority import compute_priority
from app.services.audit import record_audit
from app.services.notify import notify
from app.services.settings_service import get_config

STATUS_LABELS = {
    "submitted": ("تم الاستلام", "Submitted"),
    "under_review": ("قيد المراجعة", "Under review"),
    "verified": ("تم التحقق", "Verified"),
    "in_progress": ("قيد التنفيذ", "In progress"),
    "resolved": ("تم الحل", "Resolved"),
    "rejected": ("مرفوض", "Rejected"),
    "duplicate": ("مكرر", "Duplicate"),
}


def _notify_status(db: Session, report: Report, status: str, notes: str | None) -> None:
    ar, en = STATUS_LABELS.get(status, (status, status))
    body_ar = f"تم تحديث حالة بلاغك {report.reference} إلى «{ar}»."
    body_en = f"Your report {report.reference} is now \"{en}\"."
    if notes:
        body_ar += f" ملاحظات المراجع: {notes}"
        body_en += f" Reviewer note: {notes}"
    notify(
        db, user_id=report.user_id, report_id=report.id, type="status_change",
        title_ar=f"تحديث حالة البلاغ {report.reference}", title_en=f"Report {report.reference} updated",
        body_ar=body_ar, body_en=body_en,
    )


def apply_review(
    db: Session,
    report: Report,
    reviewer: User,
    payload: ReviewDecisionRequest,
    request: Request | None = None,
) -> dict:
    if reviewer.role not in {"reviewer", "admin"}:
        raise HTTPException(status_code=403, detail="Reviewer role required")

    action = payload.action
    from_status = report.status
    to_status = report.status
    ai_suggestion = None

    if action == "verify":
        to_status = "verified"
    elif action == "reject":
        to_status = "rejected"
    elif action == "request_info":
        to_status = "under_review"
    elif action == "set_status":
        raise HTTPException(status_code=400, detail="Use PATCH /admin/reports/{id}/status for raw status changes")
    elif action == "adjust_category":
        if not payload.category_id:
            raise HTTPException(status_code=400, detail="category_id is required")
        category = db.get(IssueCategory, uuid.UUID(payload.category_id))
        if category is None:
            raise HTTPException(status_code=404, detail="Category not found")
        prediction = report.predictions[0] if report.predictions else None
        if prediction is not None:
            ai_suggestion = json.dumps(
                {"predicted_category": prediction.predicted_category, "confidence": prediction.confidence},
                ensure_ascii=False,
            )
        report.category_id = category.id
        report.ai_review_required = False
        to_status = "under_review" if report.status == "submitted" else report.status
    elif action == "confirm_duplicate":
        if not payload.duplicate_of_report_id:
            raise HTTPException(status_code=400, detail="duplicate_of_report_id is required")
        canonical = db.get(Report, uuid.UUID(payload.duplicate_of_report_id))
        if canonical is None or canonical.id == report.id:
            raise HTTPException(status_code=400, detail="Invalid duplicate target")
        report.duplicate_of_id = canonical.id
        report.status = "duplicate"
        to_status = "duplicate"
        similarity = None
        if payload.similarity_id:
            similarity = db.get(ReportSimilarity, uuid.UUID(payload.similarity_id))
        if similarity is None:
            similarity = db.execute(
                select(ReportSimilarity).where(
                    ((ReportSimilarity.report_id == report.id) & (ReportSimilarity.similar_report_id == canonical.id))
                    | ((ReportSimilarity.report_id == canonical.id) & (ReportSimilarity.similar_report_id == report.id))
                )
            ).scalars().first()
        if similarity is not None:
            similarity.review_status = "confirmed"
            similarity.reviewed_by = reviewer.id
            similarity.reviewed_at = datetime.now(timezone.utc)
    elif action == "reject_duplicate":
        similarity = db.get(ReportSimilarity, uuid.UUID(payload.similarity_id)) if payload.similarity_id else None
        if similarity is None:
            raise HTTPException(status_code=404, detail="Similarity suggestion not found")
        similarity.review_status = "rejected"
        similarity.reviewed_by = reviewer.id
        similarity.reviewed_at = datetime.now(timezone.utc)
    elif action == "adjust_priority":
        cfg = get_config(db, "priority")
        if payload.priority_weights:
            cfg = {**cfg, "weights": {**cfg.get("weights", {}), **payload.priority_weights}}
        if payload.severity is not None:
            report.severity = payload.severity
        if payload.affected_area_m2 is not None:
            report.affected_area_m2 = payload.affected_area_m2
        breakdown = compute_priority(db, report, base_severity=report.category.base_severity if report.category else 3.0, cfg=cfg)
        report.priority_score = breakdown["score"]
        report.priority_breakdown = json.dumps(breakdown, ensure_ascii=False)
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported action {action}")

    if action not in {"adjust_category", "adjust_priority"} and to_status != from_status:
        allowed = STATUS_TRANSITIONS.get(from_status, ())
        if to_status not in allowed and reviewer.role != "admin":
            raise HTTPException(status_code=400, detail=f"Cannot move from {from_status} to {to_status}")

    report.status = to_status
    if to_status == "resolved" and report.resolved_at is None:
        report.resolved_at = datetime.now(timezone.utc)
    report.updated_at = datetime.now(timezone.utc)

    review_action = ReviewAction(
        report_id=report.id,
        reviewer_id=reviewer.id,
        action=action,
        notes=payload.notes,
        from_status=from_status,
        to_status=to_status,
        ai_suggestion=ai_suggestion,
    )
    db.add(review_action)
    db.commit()

    if to_status != from_status:
        _notify_status(db, report, to_status, payload.notes)
    else:
        notify(
            db, user_id=report.user_id, report_id=report.id, type="review_note",
            title_ar=f"تمت مراجعة البلاغ {report.reference}",
            title_en=f"Report {report.reference} reviewed",
            body_ar=f"أجرى المراجع «{action}» على بلاغك." + (f" ملاحظات: {payload.notes}" if payload.notes else ""),
            body_en=f"Reviewer performed \"{action}\" on your report." + (f" Notes: {payload.notes}" if payload.notes else ""),
        )

    record_audit(
        db, action=f"review.{action}", entity_type="report", entity_id=report.id,
        actor_id=reviewer.id, actor_role=reviewer.role, request=request,
        details={"from_status": from_status, "to_status": to_status, "notes": payload.notes},
    )
    return {
        "detail": "Review recorded",
        "report_id": str(report.id),
        "status": report.status,
        "action": action,
        "review_action_id": str(review_action.id),
        "priority_score": report.priority_score,
    }
