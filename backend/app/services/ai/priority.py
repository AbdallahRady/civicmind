"""Explainable, configurable priority score.

score = w_severity*severity + w_frequency*frequency + w_area*affected_area + w_time*time
Every component is normalised to 0..1 and the breakdown is stored on the report so
reviewers can see exactly why a report ranks where it does.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.report import Report
from app.services.geo import bbox_for_radius
from app.services.settings_service import get_config

KEYWORDS = {
    "high": ["accident", "injury", "child", "school", "hospital", "danger", "urgent", "sewage", "collapse",
             "حريق", "حادث", "إصابة", "أطفال", "مدرسة", "مستشفى", "خطر", "عاجل", "صرف صحي", "انهيار"],
    "low": ["cosmetic", "minor", "small", "paint", "تجميلي", "بسيط", "صغير", "دهان"],
}


def _severity_component(report: Report, base_severity: float) -> tuple[float, str]:
    severity = float(report.severity or base_severity)
    text = f"{report.title} {report.description}".lower()
    reason = "reviewer severity"
    if any(k in text for k in KEYWORDS["high"]):
        severity = min(5.0, severity + 1.0)
        reason = "reviewer severity + urgency keywords"
    elif any(k in text for k in KEYWORDS["low"]):
        severity = max(1.0, severity - 0.5)
        reason = "reviewer severity - minor keywords"
    return min(1.0, severity / 5.0), reason


def _frequency_component(db: Session, report: Report, cfg: dict) -> tuple[float, int, float]:
    radius = float(cfg.get("frequency_radius_m", 300))
    window_days = int(cfg.get("frequency_window_days", 30))
    cap = float(cfg.get("frequency_cap", 12))
    since = datetime.now(timezone.utc) - timedelta(days=window_days)
    min_lat, max_lat, min_lon, max_lon = bbox_for_radius(report.latitude, report.longitude, radius)

    nearby = db.execute(
        select(Report.latitude, Report.longitude).where(
            Report.id != report.id,
            Report.deleted_at.is_(None),
            Report.created_at >= since,
            Report.latitude.between(min_lat, max_lat),
            Report.longitude.between(min_lon, max_lon),
        )
    ).all()

    from app.services.geo import haversine_m

    count = sum(1 for lat, lon in nearby if haversine_m(report.latitude, report.longitude, lat, lon) <= radius)
    return min(1.0, count / cap), count, radius


def _time_component(report: Report, cfg: dict) -> float:
    horizon = float(cfg.get("time_horizon_days", 45))
    created = report.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    age_days = max(0.0, (datetime.now(timezone.utc) - created).total_seconds() / 86400)
    # Newer reports are more urgent; older reports decay smoothly instead of snapping to 0.
    return float(math.exp(-age_days / horizon))


def compute_priority(db: Session, report: Report, base_severity: float = 3.0, cfg: dict | None = None) -> dict:
    cfg = cfg or get_config(db, "priority")
    weights = cfg.get("weights", {})
    area_cap = float(cfg.get("area_cap_m2", 1500))

    severity, severity_reason = _severity_component(report, base_severity)
    frequency, nearby_count, radius = _frequency_component(db, report, cfg)
    area = min(1.0, float(report.affected_area_m2 or 40.0) / area_cap)
    recency = _time_component(report, cfg)

    components = {
        "severity": {"value": severity, "weight": float(weights.get("severity", 0.35)), "reason": severity_reason},
        "frequency": {
            "value": frequency,
            "weight": float(weights.get("frequency", 0.25)),
            "reason": f"{nearby_count} reports within {radius:.0f} m in the last {cfg.get('frequency_window_days', 30)} days",
        },
        "affected_area": {
            "value": area,
            "weight": float(weights.get("affected_area", 0.20)),
            "reason": f"{report.affected_area_m2:.0f} m² estimated (cap {area_cap:.0f} m²)",
        },
        "time": {
            "value": recency,
            "weight": float(weights.get("time", 0.20)),
            "reason": f"recency decay over {cfg.get('time_horizon_days', 45)} days",
        },
    }
    total_weight = sum(c["weight"] for c in components.values()) or 1.0
    score = sum(c["value"] * c["weight"] for c in components.values()) / total_weight
    for name, component in components.items():
        component["contribution"] = round(component["value"] * component["weight"] / total_weight, 4)
        component["value"] = round(component["value"], 4)

    return {
        "score": round(score, 4),
        "components": components,
        "weights": {k: v["weight"] for k, v in components.items()},
        "nearby_report_count": nearby_count,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }
