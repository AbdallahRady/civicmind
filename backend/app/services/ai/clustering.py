"""DBSCAN spatial clustering over report coordinates."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.report import Report
from app.services.geo import EARTH_RADIUS_M, haversine_m
from app.services.settings_service import get_config


def _load_reports(db, *, city_id=None, category_id=None, days=None, status=None, district=None):
    stmt = select(Report).where(Report.deleted_at.is_(None))
    if city_id:
        stmt = stmt.where(Report.city_id == city_id)
    if category_id:
        stmt = stmt.where(Report.category_id == category_id)
    if district:
        stmt = stmt.where(Report.district == district)
    if status:
        stmt = stmt.where(Report.status.in_(status))
    if days:
        stmt = stmt.where(Report.created_at >= datetime.now(timezone.utc) - timedelta(days=days))
    return db.execute(stmt).scalars().all()


def cluster_reports(
    db: Session,
    *,
    city_id=None,
    category_id=None,
    days: int | None = None,
    status: list[str] | None = None,
    district: str | None = None,
    eps_m: float | None = None,
    min_samples: int | None = None,
) -> dict:
    from sklearn.cluster import DBSCAN

    cfg = get_config(db, "clustering")
    eps_m = float(eps_m or cfg.get("eps_m", 180))
    min_samples = int(min_samples or cfg.get("min_samples", 3))

    reports = _load_reports(db, city_id=city_id, category_id=category_id, days=days, status=status, district=district)
    if len(reports) < min_samples:
        return {"clusters": [], "noise_count": len(reports), "total_reports": len(reports),
                "params": {"eps_m": eps_m, "min_samples": min_samples, "days": days}}

    coords = np.radians(np.array([[r.latitude, r.longitude] for r in reports]))
    labels = DBSCAN(eps=eps_m / EARTH_RADIUS_M, min_samples=min_samples, metric="haversine").fit_predict(coords)

    clusters: list[dict] = []
    for label in sorted({int(l) for l in labels if l >= 0}):
        members = [r for r, l in zip(reports, labels) if l == label]
        lat = float(np.mean([r.latitude for r in members]))
        lon = float(np.mean([r.longitude for r in members]))
        radius = max(haversine_m(lat, lon, r.latitude, r.longitude) for r in members)
        categories: dict[str, int] = {}
        statuses: dict[str, int] = {}
        for r in members:
            slug = r.category.slug if r.category else "other"
            categories[slug] = categories.get(slug, 0) + 1
            statuses[r.status] = statuses.get(r.status, 0) + 1
        dominant = max(categories.items(), key=lambda kv: kv[1])[0]
        avg_priority = float(np.mean([r.priority_score or 0 for r in members]))
        districts: dict[str, int] = {}
        for r in members:
            districts[r.district or "-"] = districts.get(r.district or "-", 0) + 1
        clusters.append(
            {
                "cluster_id": label,
                "count": len(members),
                "centre": {"latitude": round(lat, 6), "longitude": round(lon, 6)},
                "radius_m": round(radius, 1),
                "dominant_category": dominant,
                "category_mix": categories,
                "status_mix": statuses,
                "avg_priority": round(avg_priority, 4),
                "max_priority": round(max((r.priority_score or 0) for r in members), 4),
                "hotspot_score": round(len(members) * (0.4 + avg_priority), 2),
                "district": max(districts.items(), key=lambda kv: kv[1])[0],
                "first_report_at": min(r.created_at for r in members).isoformat(),
                "last_report_at": max(r.created_at for r in members).isoformat(),
                "report_ids": [str(r.id) for r in members],
                "references": [r.reference for r in members],
            }
        )
    clusters.sort(key=lambda c: c["count"], reverse=True)
    for index, cluster in enumerate(clusters, start=1):
        cluster["cluster_id"] = index

    return {
        "clusters": clusters,
        "noise_count": int(sum(1 for l in labels if l < 0)),
        "total_reports": len(reports),
        "params": {"eps_m": eps_m, "min_samples": min_samples, "days": days},
    }
