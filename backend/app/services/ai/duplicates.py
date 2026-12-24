"""Duplicate *suggestions*: never an automatic merge.

Final score blends five normalised signals:
  geo distance, text embedding similarity, image embedding similarity,
  category agreement and the time gap. Weights and threshold are configurable
  from the admin AI page (`app_settings.duplicates`).
"""
from __future__ import annotations

import json
from datetime import timedelta, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.ai import ReportEmbedding, ReportSimilarity
from app.models.report import Report
from app.services.ai.embeddings import cosine, loads
from app.services.geo import bbox_for_radius, haversine_m
from app.services.settings_service import get_config


def _embedding_map(db: Session, report_ids: list) -> dict:
    if not report_ids:
        return {}
    rows = db.execute(select(ReportEmbedding).where(ReportEmbedding.report_id.in_(report_ids))).scalars().all()
    return {r.report_id: r for r in rows}


def score_pair(report: Report, other: Report, embeddings: dict, cfg: dict) -> dict:
    weights = cfg.get("weights", {})
    radius = float(cfg.get("radius_m", 400))
    window = float(cfg.get("time_window_days", 21))

    distance = haversine_m(report.latitude, report.longitude, other.latitude, other.longitude)
    geo = max(0.0, 1.0 - distance / radius) if radius > 0 else 0.0

    emb_a, emb_b = embeddings.get(report.id), embeddings.get(other.id)
    text = max(0.0, cosine(loads(emb_a.text_vector) if emb_a else None, loads(emb_b.text_vector) if emb_b else None))
    image = max(0.0, cosine(loads(emb_a.image_vector) if emb_a else None, loads(emb_b.image_vector) if emb_b else None))

    category = 1.0 if report.category_id == other.category_id else 0.0

    created_a, created_b = report.created_at, other.created_at
    if created_a.tzinfo is None:
        created_a = created_a.replace(tzinfo=timezone.utc)
    if created_b.tzinfo is None:
        created_b = created_b.replace(tzinfo=timezone.utc)
    delta_days = abs((created_a - created_b).total_seconds()) / 86400
    time_score = max(0.0, 1.0 - delta_days / window) if window > 0 else 0.0

    components = {"geo": geo, "text": text, "image": image, "category": category, "time": time_score}
    total_weight = sum(float(weights.get(k, 0.0)) for k in components) or 1.0
    score = sum(components[k] * float(weights.get(k, 0.0)) for k in components) / total_weight

    return {
        "score": round(score, 4),
        "components": {k: round(v, 4) for k, v in components.items()},
        "weights": {k: float(weights.get(k, 0.0)) for k in components},
        "distance_m": round(distance, 1),
        "time_gap_days": round(delta_days, 2),
        "other_id": str(other.id),
    }


def find_candidates(db: Session, report: Report, cfg: dict | None = None, persist: bool = True) -> list[dict]:
    cfg = cfg or get_config(db, "duplicates")
    radius = float(cfg.get("radius_m", 400))
    window = int(cfg.get("time_window_days", 21))
    threshold = float(cfg.get("threshold", 0.6))
    limit = int(cfg.get("max_candidates", 5))

    since = report.created_at - timedelta(days=window)
    until = report.created_at + timedelta(days=window)
    min_lat, max_lat, min_lon, max_lon = bbox_for_radius(report.latitude, report.longitude, radius)

    others = db.execute(
        select(Report).where(
            Report.id != report.id,
            Report.deleted_at.is_(None),
            Report.created_at.between(since, until),
            Report.latitude.between(min_lat, max_lat),
            Report.longitude.between(min_lon, max_lon),
        )
    ).scalars().all()

    embeddings = _embedding_map(db, [report.id] + [o.id for o in others])
    scored = [score_pair(report, other, embeddings, cfg) for other in others]
    by_id = {str(o.id): o for o in others}
    scored.sort(key=lambda item: item["score"], reverse=True)
    above = [s for s in scored if s["score"] >= threshold][:limit]

    results = []
    for item in above:
        other = by_id[item["other_id"]]
        results.append(
            {
                "report_id": str(other.id),
                "reference": other.reference,
                "title": other.title,
                "status": other.status,
                "latitude": other.latitude,
                "longitude": other.longitude,
                "created_at": other.created_at.isoformat(),
                "similarity_score": item["score"],
                "components": item["components"],
                "distance_m": item["distance_m"],
                "time_gap_days": item["time_gap_days"],
            }
        )
        if persist:
            existing = db.execute(
                select(ReportSimilarity).where(
                    or_(
                        (ReportSimilarity.report_id == report.id) & (ReportSimilarity.similar_report_id == other.id),
                        (ReportSimilarity.report_id == other.id) & (ReportSimilarity.similar_report_id == report.id),
                    )
                )
            ).scalars().first()
            payload = json.dumps(
                {"components": item["components"], "weights": item["weights"],
                 "distance_m": item["distance_m"], "time_gap_days": item["time_gap_days"]},
                ensure_ascii=False,
            )
            if existing is None:
                db.add(
                    ReportSimilarity(
                        report_id=report.id,
                        similar_report_id=other.id,
                        similarity_score=item["score"],
                        detection_method="hybrid:geo+text+image+category+time",
                        component_scores=payload,
                    )
                )
            elif existing.review_status == "pending":
                existing.similarity_score = item["score"]
                existing.component_scores = payload
    if persist:
        db.commit()
    return results


def candidates_for(db: Session, report: Report) -> list[dict]:
    """Read stored suggestions (either direction of the pair) for the report detail page."""
    rows = db.execute(
        select(ReportSimilarity).where(
            or_(ReportSimilarity.report_id == report.id, ReportSimilarity.similar_report_id == report.id)
        ).order_by(ReportSimilarity.similarity_score.desc())
    ).scalars().all()
    out = []
    for row in rows:
        other_id = row.similar_report_id if row.report_id == report.id else row.report_id
        other = db.get(Report, other_id)
        if other is None or other.deleted_at is not None:
            continue
        components = {}
        if row.component_scores:
            try:
                components = json.loads(row.component_scores)
            except json.JSONDecodeError:
                components = {}
        out.append(
            {
                "similarity_id": str(row.id),
                "report_id": str(other.id),
                "reference": other.reference,
                "title": other.title,
                "status": other.status,
                "district": other.district,
                "latitude": other.latitude,
                "longitude": other.longitude,
                "created_at": other.created_at.isoformat(),
                "similarity_score": round(row.similarity_score, 4),
                "review_status": row.review_status,
                "components": components.get("components", {}),
                "distance_m": components.get("distance_m"),
                "time_gap_days": components.get("time_gap_days"),
            }
        )
    return out
