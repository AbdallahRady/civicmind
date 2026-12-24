"""Response shaping, including the privacy rules for citizen data."""
from __future__ import annotations

import json
import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai import AIPrediction
from app.models.category import IssueCategory
from app.models.report import Report
from app.models.user import User
from app.services.geo import fuzz_location

STAFF_ROLES = {"reviewer", "admin"}


def media_url(path: str | None) -> str | None:
    if not path:
        return None
    return f"{settings.media_url}/{path.lstrip('/')}"


def category_dict(category: IssueCategory | None) -> dict | None:
    if category is None:
        return None
    return {
        "id": str(category.id),
        "slug": category.slug,
        "name_ar": category.name_ar,
        "name_en": category.name_en,
        "description_ar": category.description_ar,
        "description_en": category.description_en,
        "color": category.color,
        "icon": category.icon,
        "base_severity": category.base_severity,
        "clip_prompt": category.clip_prompt,
        "is_active": category.is_active,
        "sort_order": category.sort_order,
    }


def user_self(user: User) -> dict:
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "preferred_language": user.preferred_language,
        "district": user.district,
        "is_active": user.is_active,
        "notifications_email": user.notifications_email,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
    }


def user_admin(user: User) -> dict:
    data = user_self(user)
    data["report_count"] = getattr(user, "report_count", None)
    return data


def reporter_public(user: User | None) -> dict | None:
    """Citizen identity is never exposed publicly: first name + last initial only."""
    if user is None:
        return None
    parts = user.full_name.split()
    display = parts[0] + (f" {parts[-1][0]}." if len(parts) > 1 else "")
    return {"display_name": display}


def prediction_dict(prediction: AIPrediction | None, *, full: bool = True) -> dict | None:
    if prediction is None:
        return None
    scores = {}
    if prediction.all_scores:
        try:
            scores = json.loads(prediction.all_scores)
        except json.JSONDecodeError:
            scores = {}
    data = {
        "id": str(prediction.id),
        "model_name": prediction.model_name,
        "model_version": prediction.model_version,
        "predicted_category": prediction.predicted_category,
        "confidence": prediction.confidence,
        "processing_status": prediction.processing_status,
        "threshold": prediction.threshold,
        "requires_review": prediction.requires_review,
        "latency_ms": prediction.latency_ms,
        "created_at": prediction.created_at.isoformat() if prediction.created_at else None,
        "error_message": prediction.error_message,
    }
    if full:
        data["scores"] = scores
    return data


def _priority_breakdown(report: Report) -> dict | None:
    if not report.priority_breakdown:
        return None
    try:
        return json.loads(report.priority_breakdown)
    except json.JSONDecodeError:
        return None


def location_for(report: Report, viewer: User | None) -> tuple[float, float, bool]:
    """Public views get a deterministically fuzzed location; staff and the owner get the exact pin."""
    if viewer is not None and (viewer.role in STAFF_ROLES or viewer.id == report.user_id):
        return report.latitude, report.longitude, False
    lat, lon = fuzz_location(report.latitude, report.longitude, settings.public_location_fuzz_m, str(report.id))
    return lat, lon, True


def report_card(report: Report, viewer: User | None) -> dict:
    lat, lon, fuzzed = location_for(report, viewer)
    images = sorted(report.images, key=lambda i: i.uploaded_at)
    latest = report.predictions[0] if report.predictions else None
    data: dict[str, Any] = {
        "id": str(report.id),
        "reference": report.reference,
        "title": report.title,
        "description": report.description[:280],
        "status": report.status,
        "category": category_dict(report.category),
        "district": report.district,
        "address_text": None if fuzzed else report.address_text,
        "latitude": lat,
        "longitude": lon,
        "location_fuzzed": fuzzed,
        "priority_score": round(report.priority_score or 0, 4),
        "severity": report.severity,
        "affected_area_m2": report.affected_area_m2,
        "created_at": report.created_at.isoformat(),
        "updated_at": report.updated_at.isoformat() if report.updated_at else None,
        "resolved_at": report.resolved_at.isoformat() if report.resolved_at else None,
        "image_url": media_url(images[0].storage_path) if images else None,
        "image_count": len(images),
        "ai_review_required": report.ai_review_required,
        "ai_prediction": prediction_dict(latest, full=False) if latest else None,
        "reporter": reporter_public(report.user) if viewer and viewer.role in STAFF_ROLES else None,
        "is_mine": bool(viewer and viewer.id == report.user_id),
        "duplicate_of_id": str(report.duplicate_of_id) if report.duplicate_of_id else None,
    }
    if viewer is not None and viewer.role == "admin" and report.user is not None:
        data["reporter_contact"] = {"email": report.user.email, "phone": report.user.phone}
    return data


def report_detail(report: Report, viewer: User | None, *, duplicates: list[dict] | None = None,
                  review_history: list[dict] | None = None) -> dict:
    data = report_card(report, viewer)
    data["description"] = report.description
    images = sorted(report.images, key=lambda i: i.uploaded_at)
    data["images"] = [
        {
            "id": str(image.id),
            "url": media_url(image.storage_path),
            "mime_type": image.mime_type,
            "file_size": image.file_size,
            "width": image.width,
            "height": image.height,
            "uploaded_at": image.uploaded_at.isoformat(),
        }
        for image in images
    ]
    predictions = sorted(report.predictions, key=lambda p: p.created_at or 0, reverse=True)
    data["ai_prediction"] = prediction_dict(predictions[0], full=True) if predictions else None
    data["ai_history"] = [prediction_dict(p, full=False) for p in predictions[:5]]
    data["priority"] = _priority_breakdown(report)
    data["duplicates"] = duplicates or []
    data["review_history"] = review_history or []
    data["timeline"] = [
        {"at": report.created_at.isoformat(), "event": "submitted", "status": "submitted"},
        *[
            {"at": action["created_at"], "event": action["action"], "status": action.get("to_status"),
             "notes": action.get("notes"), "actor": action.get("reviewer_name")}
            for action in (review_history or [])
        ],
    ]
    if report.resolved_at:
        data["timeline"].append({"at": report.resolved_at.isoformat(), "event": "resolved", "status": "resolved"})
    data["allowed_transitions"] = _allowed_transitions(report, viewer)
    return data


def _allowed_transitions(report: Report, viewer: User | None) -> list[str]:
    from app.models.report import STATUS_TRANSITIONS

    if viewer is None:
        return []
    if viewer.role in STAFF_ROLES:
        return list(STATUS_TRANSITIONS.get(report.status, ()))
    if viewer.id == report.user_id and report.status in {"submitted", "rejected"}:
        return ["cancelled_by_citizen"]
    return []


def review_action_dict(action, reviewer_name: str | None = None) -> dict:
    return {
        "id": str(action.id),
        "action": action.action,
        "notes": action.notes,
        "from_status": action.from_status,
        "to_status": action.to_status,
        "created_at": action.created_at.isoformat(),
        "reviewer_name": reviewer_name,
        "reviewer_id": str(action.reviewer_id) if action.reviewer_id else None,
    }


def notification_dict(record, lang: str = "en") -> dict:
    return {
        "id": str(record.id),
        "type": record.type,
        "title": record.title_ar if lang == "ar" else record.title_en,
        "title_ar": record.title_ar,
        "title_en": record.title_en,
        "body": record.body_ar if lang == "ar" else record.body_en,
        "body_ar": record.body_ar,
        "body_en": record.body_en,
        "is_read": record.is_read,
        "report_id": str(record.report_id) if record.report_id else None,
        "created_at": record.created_at.isoformat(),
    }


def load_duplicates(db: Session, report: Report) -> list[dict]:
    from app.services.ai.duplicates import candidates_for

    return candidates_for(db, report)


def review_history(db: Session, report: Report) -> list[dict]:
    from app.models.review import ReviewAction

    rows = (
        db.query(ReviewAction)
        .filter(ReviewAction.report_id == report.id)
        .order_by(ReviewAction.created_at.desc())
        .all()
    )
    out = []
    for action in rows:
        name = action.reviewer.full_name if action.reviewer else None
        out.append(review_action_dict(action, name))
    return out
