from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.api.deps import require_staff
from app.db.session import get_db
from app.models.category import IssueCategory
from app.models.city import City
from app.models.report import Report
from app.models.user import User
from app.schemas.ai import AnalystAskRequest
from app.services.ai.analyst import answer_question
from app.services.ai.clustering import cluster_reports
from app.services.settings_service import get_config

router = APIRouter()


def _since(days: int | None) -> datetime | None:
    return datetime.now(timezone.utc) - timedelta(days=days) if days else None


@router.get("/overview")
def overview(days: int | None = Query(None, ge=1, le=3650), city_id: str | None = None,
             user: User = Depends(require_staff), db: Session = Depends(get_db)):
    since = _since(days)
    base = select(func.count(Report.id)).where(Report.deleted_at.is_(None))
    if since:
        base = base.where(Report.created_at >= since)
    if city_id:
        base = base.where(Report.city_id == uuid.UUID(city_id))
    total = int(db.execute(base).scalar() or 0)

    status_stmt = select(Report.status, func.count(Report.id)).where(Report.deleted_at.is_(None))
    if since:
        status_stmt = status_stmt.where(Report.created_at >= since)
    status_stmt = status_stmt.group_by(Report.status)
    statuses = {r[0]: int(r[1]) for r in db.execute(status_stmt).all()}

    resolved = statuses.get("resolved", 0)
    avg_priority = db.execute(
        select(func.avg(Report.priority_score)).where(Report.deleted_at.is_(None))
    ).scalar() or 0

    last_7 = db.execute(
        select(func.count(Report.id)).where(Report.deleted_at.is_(None),
                                            Report.created_at >= datetime.now(timezone.utc) - timedelta(days=7))
    ).scalar() or 0
    prev_7 = db.execute(
        select(func.count(Report.id)).where(
            Report.deleted_at.is_(None),
            Report.created_at >= datetime.now(timezone.utc) - timedelta(days=14),
            Report.created_at < datetime.now(timezone.utc) - timedelta(days=7),
        )
    ).scalar() or 0

    avg_resolution = db.execute(
        select(func.avg(func.julianday(Report.resolved_at) - func.julianday(Report.created_at)))
        .where(Report.resolved_at.is_not(None), Report.deleted_at.is_(None))
    ).scalar()
    if avg_resolution is None:
        dialect = db.bind.dialect.name
        if dialect == "postgresql":
            avg_resolution = db.execute(
                select(func.avg(func.extract("epoch", Report.resolved_at - Report.created_at)) / 86400.0)
                .where(Report.resolved_at.is_not(None))
            ).scalar()

    clusters = cluster_reports(db, days=days, city_id=uuid.UUID(city_id) if city_id else None)
    pending_review = db.execute(
        select(func.count(Report.id)).where(Report.deleted_at.is_(None), Report.status.in_(["submitted", "under_review"]))
    ).scalar() or 0
    ai_flags = db.execute(
        select(func.count(Report.id)).where(Report.deleted_at.is_(None), Report.ai_review_required.is_(True))
    ).scalar() or 0

    return {
        "total_reports": total,
        "statuses": statuses,
        "resolved": resolved,
        "resolution_rate": round(resolved / total * 100, 1) if total else 0.0,
        "avg_priority": round(float(avg_priority), 3),
        "avg_resolution_days": round(float(avg_resolution), 2) if avg_resolution else None,
        "last_7_days": int(last_7),
        "previous_7_days": int(prev_7),
        "week_change_pct": round((int(last_7) - int(prev_7)) / int(prev_7) * 100, 1) if prev_7 else None,
        "pending_review": int(pending_review),
        "ai_review_flagged": int(ai_flags),
        "active_clusters": len(clusters["clusters"]),
        "clustered_reports": sum(c["count"] for c in clusters["clusters"]),
        "window_days": days,
    }


@router.get("/categories")
def categories(days: int | None = Query(None, ge=1, le=3650), user: User = Depends(require_staff),
               db: Session = Depends(get_db)):
    since = _since(days)
    stmt = (
        select(
            IssueCategory.id, IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar, IssueCategory.color,
            func.count(Report.id).label("total"),
            func.sum(case((Report.status == "resolved", 1), else_=0)).label("resolved"),
            func.avg(Report.priority_score).label("avg_priority"),
        )
        .join(Report, Report.category_id == IssueCategory.id)
        .where(Report.deleted_at.is_(None))
        .group_by(IssueCategory.id, IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar, IssueCategory.color)
        .order_by(func.count(Report.id).desc())
    )
    if since:
        stmt = stmt.where(Report.created_at >= since)
    rows = db.execute(stmt).all()
    total = sum(int(r.total) for r in rows) or 1
    return {
        "items": [
            {
                "id": str(r.id),
                "slug": r.slug,
                "name_en": r.name_en,
                "name_ar": r.name_ar,
                "color": r.color,
                "count": int(r.total),
                "resolved": int(r.resolved or 0),
                "resolution_rate": round(int(r.resolved or 0) / int(r.total) * 100, 1) if int(r.total) else 0.0,
                "avg_priority": round(float(r.avg_priority or 0), 3),
                "share": round(int(r.total) / total * 100, 1),
            }
            for r in rows
        ],
        "total": sum(int(r.total) for r in rows),
    }


@router.get("/regions")
def regions(days: int | None = Query(None, ge=1, le=3650), user: User = Depends(require_staff),
            db: Session = Depends(get_db)):
    since = _since(days)
    stmt = (
        select(
            Report.district,
            func.count(Report.id),
            func.sum(case((Report.status == "resolved", 1), else_=0)),
            func.avg(Report.priority_score),
            func.avg(Report.latitude),
            func.avg(Report.longitude),
        )
        .where(Report.deleted_at.is_(None), Report.district.is_not(None))
        .group_by(Report.district)
        .order_by(func.count(Report.id).desc())
    )
    if since:
        stmt = stmt.where(Report.created_at >= since)
    rows = db.execute(stmt).all()

    items = []
    for r in rows:
        top_category = db.execute(
            select(IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar, func.count(Report.id))
            .join(Report, Report.category_id == IssueCategory.id)
            .where(Report.district == r[0], Report.deleted_at.is_(None))
            .group_by(IssueCategory.slug, IssueCategory.name_en, IssueCategory.name_ar)
            .order_by(func.count(Report.id).desc())
            .limit(1)
        ).first()
        items.append({
            "district": r[0],
            "count": int(r[1]),
            "resolved": int(r[2] or 0),
            "resolution_rate": round(int(r[2] or 0) / int(r[1]) * 100, 1) if int(r[1]) else 0.0,
            "avg_priority": round(float(r[3] or 0), 3),
            "centroid": {"latitude": round(float(r[4]), 6), "longitude": round(float(r[5]), 6)},
            "top_category": {"slug": top_category[0], "name_en": top_category[1], "name_ar": top_category[2],
                             "count": int(top_category[3])} if top_category else None,
        })
    return {"items": items}


@router.get("/trends")
def trends(days: int = Query(180, ge=7, le=1095), granularity: str = Query("month", pattern="^(day|week|month)$"),
           category: str | None = None, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    dialect = db.bind.dialect.name
    since = datetime.now(timezone.utc) - timedelta(days=days)
    if granularity == "day":
        fmt = "%Y-%m-%d"
    elif granularity == "week":
        fmt = "%Y-%W"
    else:
        fmt = "%Y-%m"
    bucket = func.to_char(Report.created_at, fmt) if dialect == "postgresql" else func.strftime(fmt, Report.created_at)

    stmt = (
        select(bucket.label("bucket"), Report.status, func.count(Report.id))
        .where(Report.deleted_at.is_(None), Report.created_at >= since)
        .group_by("bucket", Report.status)
        .order_by("bucket")
    )
    if category:
        stmt = stmt.join(IssueCategory, IssueCategory.id == Report.category_id).where(IssueCategory.slug == category)
    rows = db.execute(stmt).all()

    buckets: dict[str, dict] = {}
    for bucket_value, status_value, count in rows:
        if not bucket_value:
            continue
        entry = buckets.setdefault(bucket_value, {"period": bucket_value, "total": 0, "resolved": 0, "open": 0})
        entry["total"] += int(count)
        if status_value == "resolved":
            entry["resolved"] += int(count)
        elif status_value in {"submitted", "under_review", "verified", "in_progress"}:
            entry["open"] += int(count)
    series = [buckets[k] for k in sorted(buckets)]

    category_series = []
    cat_stmt = (
        select(bucket.label("bucket"), IssueCategory.slug, func.count(Report.id))
        .join(IssueCategory, IssueCategory.id == Report.category_id)
        .where(Report.deleted_at.is_(None), Report.created_at >= since)
        .group_by("bucket", IssueCategory.slug)
        .order_by("bucket")
    )
    if category:
        cat_stmt = cat_stmt.where(IssueCategory.slug == category)
    cat_rows = db.execute(cat_stmt).all()
    periods = sorted({r[0] for r in cat_rows if r[0]})
    slugs = sorted({r[1] for r in cat_rows})
    lookup = {(r[0], r[1]): int(r[2]) for r in cat_rows if r[0]}
    for slug in slugs:
        category_series.append({
            "slug": slug,
            "values": [{"period": p, "count": lookup.get((p, slug), 0)} for p in periods],
        })
    return {"series": series, "by_category": category_series, "granularity": granularity, "days": days}


@router.get("/clusters")
def clusters(
    days: int | None = Query(None, ge=1, le=3650),
    category: str | None = None,
    status: list[str] | None = Query(None),
    district: str | None = None,
    eps_m: float | None = Query(None, ge=20, le=5000),
    min_samples: int | None = Query(None, ge=2, le=50),
    city_id: str | None = None,
    user: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    category_id = None
    if category:
        row = db.execute(select(IssueCategory).where(IssueCategory.slug == category)).scalars().first()
        if row is None:
            raise HTTPException(status_code=404, detail="Category not found")
        category_id = row.id
    result = cluster_reports(
        db, city_id=uuid.UUID(city_id) if city_id else None, category_id=category_id, days=days,
        status=status, district=district, eps_m=eps_m, min_samples=min_samples,
    )
    result["config"] = get_config(db, "clustering")
    return result


@router.post("/ask")
def ask(payload: AnalystAskRequest, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    result = answer_question(db, payload.question, payload.language, user_id=user.id)
    return result
