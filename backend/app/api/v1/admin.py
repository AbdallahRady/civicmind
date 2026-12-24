from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_admin, require_staff
from app.api.serializers import category_dict, report_card, review_history, user_admin
from app.api.v1.reports import _apply_filters, _resolve_category
from app.db.session import get_db
from app.models.ai import AIJob, AIPrediction, ReportSimilarity
from app.models.audit import AuditLog
from app.models.category import IssueCategory
from app.models.city import City
from app.models.report import Report
from app.models.review import ReviewAction
from app.models.user import User
from app.schemas.report import ReviewDecisionRequest
from app.services.audit import record_audit
from app.services.jobs import enqueue_report_pipeline
from app.services.notify import notify
from app.services.review import apply_review
from app.services.settings_service import DEFAULT_CONFIG, all_configs, get_config, set_config

router = APIRouter()


@router.get("/users")
def list_users(
    search: str | None = None,
    role: str | None = Query(None, pattern="^(citizen|reviewer|admin)$"),
    is_active: bool | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(User)
    if search:
        pattern = f"%{search.lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(pattern), func.lower(User.email).like(pattern)))
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    total = int(db.execute(select(func.count()).select_from(stmt.subquery())).scalar() or 0)
    rows = db.execute(stmt.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).scalars().all()

    counts = dict(
        db.execute(
            select(Report.user_id, func.count(Report.id)).where(Report.deleted_at.is_(None)).group_by(Report.user_id)
        ).all()
    )
    items = []
    for row in rows:
        data = user_admin(row)
        data["report_count"] = int(counts.get(row.id, 0))
        items.append(data)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.patch("/users/{user_id}")
def update_user(
    user_id: uuid.UUID,
    payload: dict,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == admin.id and payload.get("is_active") is False:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")

    allowed = {"full_name", "role", "is_active", "preferred_language", "district", "notifications_email"}
    changes = {k: v for k, v in payload.items() if k in allowed}
    if "role" in changes and changes["role"] not in {"citizen", "reviewer", "admin"}:
        raise HTTPException(status_code=400, detail="Invalid role")
    for field, value in changes.items():
        setattr(target, field, value)
    db.commit()
    record_audit(db, action="admin.user_update", entity_type="user", entity_id=target.id, actor_id=admin.id,
                 actor_role=admin.role, request=request, details=changes)
    if "is_active" in changes:
        notify(
            db, user_id=target.id, type="account_status",
            title_ar="تم تحديث حالة الحساب", title_en="Account status updated",
            body_ar="تم تحديث حالة حسابك بواسطة الإدارة.", body_en="An administrator updated your account status.",
        )
    data = user_admin(target)
    data["report_count"] = int(
        db.execute(select(func.count(Report.id)).where(Report.user_id == target.id)).scalar() or 0
    )
    return data


@router.get("/reports")
def list_all_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    status: list[str] | None = Query(None),
    category: str | None = None,
    district: str | None = None,
    search: str | None = None,
    days: int | None = None,
    bbox: str | None = None,
    min_priority: float | None = None,
    review_required: bool | None = None,
    sort: str = Query("recent", pattern="^(recent|oldest|priority)$"),
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    stmt = select(Report).where(Report.deleted_at.is_(None))
    stmt = _apply_filters(stmt, status_list=status, category=category, district=district, search=search, days=days,
                          bbox=bbox, min_priority=min_priority, review_required=review_required,
                          mine_user=None, city_id=None)
    total = int(db.execute(select(func.count()).select_from(stmt.subquery())).scalar() or 0)
    if sort == "priority":
        stmt = stmt.order_by(Report.priority_score.desc())
    elif sort == "oldest":
        stmt = stmt.order_by(Report.created_at.asc())
    else:
        stmt = stmt.order_by(Report.created_at.desc())
    rows = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).scalars().all()
    return {
        "items": [report_card(r, user) for r in rows],
        "total": total, "page": page, "page_size": page_size,
        "pages": (total + page_size - 1) // page_size,
    }


@router.patch("/reports/{report_id}/status")
def change_status(
    report_id: uuid.UUID,
    payload: dict,
    request: Request,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    new_status = payload.get("status")
    if new_status not in {"submitted", "under_review", "verified", "in_progress", "resolved", "rejected", "duplicate"}:
        raise HTTPException(status_code=400, detail="Invalid status")
    from app.models.report import STATUS_TRANSITIONS

    if user.role != "admin" and new_status not in STATUS_TRANSITIONS.get(report.status, ()):
        raise HTTPException(status_code=400, detail=f"Cannot move from {report.status} to {new_status}")

    previous = report.status
    report.status = new_status
    if new_status == "resolved" and report.resolved_at is None:
        report.resolved_at = datetime.now(timezone.utc)
    report.updated_at = datetime.now(timezone.utc)
    db.add(ReviewAction(report_id=report.id, reviewer_id=user.id, action="status_change",
                        notes=payload.get("notes"), from_status=previous, to_status=new_status))
    db.commit()
    record_audit(db, action="admin.report_status", entity_type="report", entity_id=report.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"from": previous, "to": new_status})
    notify(
        db, user_id=report.user_id, report_id=report.id, type="status_change",
        title_ar=f"تحديث حالة البلاغ {report.reference}", title_en=f"Report {report.reference} updated",
        body_ar=f"الحالة الجديدة: {new_status}", body_en=f"New status: {new_status}",
    )
    return {"report_id": str(report.id), "status": report.status}


@router.post("/reports/{report_id}/review")
def review(
    report_id: uuid.UUID,
    payload: ReviewDecisionRequest,
    request: Request,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    return apply_review(db, report, user, payload, request)


@router.get("/reports/{report_id}/history")
def history(report_id: uuid.UUID, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"items": review_history(db, report)}


@router.get("/reviews")
def recent_reviews(limit: int = Query(60, ge=1, le=300), user: User = Depends(require_staff),
                   db: Session = Depends(get_db)):
    rows = db.execute(select(ReviewAction).order_by(ReviewAction.created_at.desc()).limit(limit)).scalars().all()
    reports = {r.id: r for r in db.execute(
        select(Report).where(Report.id.in_([row.report_id for row in rows]))
    ).scalars().all()}
    reviewers = {u.id: u.full_name for u in db.execute(
        select(User).where(User.id.in_([row.reviewer_id for row in rows if row.reviewer_id]))
    ).scalars().all()}
    return {
        "items": [
            {
                "id": str(row.id), "action": row.action, "notes": row.notes,
                "from_status": row.from_status, "to_status": row.to_status,
                "reviewer": reviewers.get(row.reviewer_id),
                "report_id": str(row.report_id),
                "report_reference": reports[row.report_id].reference if row.report_id in reports else None,
                "report_title": reports[row.report_id].title if row.report_id in reports else None,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ]
    }


@router.get("/audit")
def audit_log(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    action: str | None = None,
    entity_type: str | None = None,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action.like(f"{action}%"))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    total = int(db.execute(select(func.count()).select_from(stmt.subquery())).scalar() or 0)
    rows = db.execute(stmt.order_by(AuditLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).scalars().all()
    actors = {
        u.id: u.full_name
        for u in db.execute(select(User).where(User.id.in_([r.actor_id for r in rows if r.actor_id]))).scalars().all()
    }
    return {
        "items": [
            {
                "id": str(r.id), "action": r.action, "entity_type": r.entity_type, "entity_id": r.entity_id,
                "actor": actors.get(r.actor_id), "actor_role": r.actor_role, "ip_address": r.ip_address,
                "details": json.loads(r.details) if r.details else None,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        "total": total, "page": page, "page_size": page_size,
    }


@router.get("/settings")
def settings_view(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return {"items": all_configs(db), "defaults": DEFAULT_CONFIG}


@router.patch("/settings/{key}")
def settings_update(key: str, payload: dict, request: Request, user: User = Depends(require_admin),
                    db: Session = Depends(get_db)):
    if key not in DEFAULT_CONFIG:
        raise HTTPException(status_code=404, detail="Unknown settings key")
    value = payload.get("value", payload)
    updated = set_config(db, key, value, updated_by=str(user.id))
    record_audit(db, action="admin.settings_update", entity_type="settings", entity_id=key, actor_id=user.id,
                 actor_role=user.role, request=request, details={"value": value})
    return {"key": key, "value": updated}


@router.get("/categories")
def list_categories(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    rows = db.execute(select(IssueCategory).order_by(IssueCategory.sort_order)).scalars().all()
    counts = dict(db.execute(select(Report.category_id, func.count(Report.id)).where(Report.deleted_at.is_(None)).group_by(Report.category_id)).all())
    items = []
    for row in rows:
        data = category_dict(row)
        data["report_count"] = int(counts.get(row.id, 0))
        items.append(data)
    return {"items": items}


@router.patch("/categories/{category_id}")
def update_category(category_id: uuid.UUID, payload: dict, request: Request,
                    user: User = Depends(require_admin), db: Session = Depends(get_db)):
    category = db.get(IssueCategory, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    allowed = {"name_ar", "name_en", "description_ar", "description_en", "clip_prompt", "base_severity",
               "color", "is_active", "sort_order"}
    changes = {k: v for k, v in payload.items() if k in allowed}
    for field, value in changes.items():
        setattr(category, field, value)
    db.commit()
    record_audit(db, action="admin.category_update", entity_type="category", entity_id=category.id,
                 actor_id=user.id, actor_role=user.role, request=request, details=changes)
    return category_dict(category)


@router.get("/ai/summary")
def ai_summary(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    predictions = db.execute(select(AIPrediction)).scalars().all()
    completed = [p for p in predictions if p.processing_status == "completed"]
    categories = {c.id: c.slug for c in db.execute(select(IssueCategory)).scalars().all()}
    reports = {r.id: r for r in db.execute(select(Report)).scalars().all()}
    agree = sum(1 for p in completed if p.report_id in reports and categories.get(reports[p.report_id].category_id) == p.predicted_category)
    recent_jobs = db.execute(select(AIJob).order_by(AIJob.created_at.desc()).limit(10)).scalars().all()
    duplicates_pending = int(db.execute(select(func.count(ReportSimilarity.id)).where(ReportSimilarity.review_status == "pending")).scalar() or 0)
    duplicates_confirmed = int(db.execute(select(func.count(ReportSimilarity.id)).where(ReportSimilarity.review_status == "confirmed")).scalar() or 0)
    by_category: dict[str, int] = {}
    for p in completed:
        by_category[p.predicted_category] = by_category.get(p.predicted_category, 0) + 1
    from app.services.ai.runtime import status as runtime_status

    return {
        "predictions_total": len(predictions),
        "predictions_completed": len(completed),
        "avg_confidence": round(sum(p.confidence for p in completed) / len(completed), 4) if completed else 0.0,
        "agreement_rate": round(agree / len(completed) * 100, 1) if completed else 0.0,
        "requires_review": sum(1 for p in completed if p.requires_review),
        "by_predicted_category": by_category,
        "duplicates_pending": duplicates_pending,
        "duplicates_confirmed": duplicates_confirmed,
        "recent_jobs": [
            {"id": str(j.id), "type": j.type, "status": j.status, "attempts": j.attempts,
             "duration_ms": j.duration_ms, "error": j.error, "created_at": j.created_at.isoformat()}
            for j in recent_jobs
        ],
        "runtime": runtime_status(),
        "config": get_config(db, "ai"),
    }


@router.get("/cities")
def admin_cities(user: User = Depends(require_staff), db: Session = Depends(get_db)):
    rows = db.execute(select(City)).scalars().all()
    counts = dict(db.execute(select(Report.city_id, func.count(Report.id)).where(Report.deleted_at.is_(None)).group_by(Report.city_id)).all())
    return {
        "items": [
            {
                "id": str(c.id), "name_ar": c.name_ar, "name_en": c.name_en, "country": c.country,
                "center": {"latitude": c.center_lat, "longitude": c.center_lon},
                "default_zoom": c.default_zoom, "boundary": c.boundary, "is_active": c.is_active,
                "report_count": int(counts.get(c.id, 0)),
            }
            for c in rows
        ]
    }


@router.patch("/cities/{city_id}")
def update_city(city_id: uuid.UUID, payload: dict, request: Request, user: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    city = db.get(City, city_id)
    if city is None:
        raise HTTPException(status_code=404, detail="City not found")
    for field in ("name_ar", "name_en", "is_active", "default_zoom"):
        if field in payload:
            setattr(city, field, payload[field])
    if "center" in payload:
        city.center_lat = float(payload["center"]["latitude"])
        city.center_lon = float(payload["center"]["longitude"])
    db.commit()
    record_audit(db, action="admin.city_update", entity_type="city", entity_id=city.id, actor_id=user.id,
                 actor_role=user.role, request=request, details=payload)
    return {"id": str(city.id), "name_en": city.name_en, "name_ar": city.name_ar, "is_active": city.is_active}


@router.post("/reports/{report_id}/reprocess")
def reprocess(report_id: uuid.UUID, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    job = enqueue_report_pipeline(db, report.id)
    return {"job_id": str(job.id), "status": job.status}
