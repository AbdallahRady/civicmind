from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_optional_user
from app.api.serializers import category_dict
from app.db.session import get_db
from app.models.category import IssueCategory
from app.models.city import City
from app.models.report import Report
from app.models.user import User
from app.services.ai.runtime import status as ai_status
from app.services.places import AREAS
from app.services.settings_service import all_configs

router = APIRouter()


@router.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(select(1))
    return {"status": "ok", "service": "civicmind-api", "database": "up"}


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    rows = db.execute(select(IssueCategory).order_by(IssueCategory.sort_order)).scalars().all()
    return {"items": [category_dict(c) for c in rows]}


@router.get("/cities")
def list_cities(db: Session = Depends(get_db)):
    rows = db.execute(select(City).where(City.is_active.is_(True))).scalars().all()
    return {
        "items": [
            {
                "id": str(c.id),
                "name_ar": c.name_ar,
                "name_en": c.name_en,
                "country": c.country,
                "center": {"latitude": c.center_lat, "longitude": c.center_lon},
                "default_zoom": c.default_zoom,
                "boundary": c.boundary,
                "timezone": c.timezone,
            }
            for c in rows
        ]
    }


@router.get("/districts")
def list_districts(db: Session = Depends(get_db)):
    rows = db.execute(
        select(Report.district, func.count(Report.id))
        .where(Report.deleted_at.is_(None), Report.district.is_not(None))
        .group_by(Report.district)
        .order_by(func.count(Report.id).desc())
    ).all()
    return {"items": [{"name": r[0], "count": int(r[1])} for r in rows], "areas": AREAS}


@router.get("/public/stats")
def public_stats(db: Session = Depends(get_db)):
    """Real counters for the landing page."""
    total = db.execute(select(func.count(Report.id)).where(Report.deleted_at.is_(None))).scalar() or 0
    resolved = db.execute(
        select(func.count(Report.id)).where(Report.deleted_at.is_(None), Report.status == "resolved")
    ).scalar() or 0
    citizens = db.execute(select(func.count(User.id)).where(User.role == "citizen")).scalar() or 0
    categories = db.execute(select(func.count(IssueCategory.id)).where(IssueCategory.is_active.is_(True))).scalar() or 0
    districts = db.execute(
        select(func.count(func.distinct(Report.district))).where(Report.deleted_at.is_(None))
    ).scalar() or 0
    return {
        "total_reports": int(total),
        "resolved_reports": int(resolved),
        "citizens": int(citizens),
        "categories": int(categories),
        "districts_covered": int(districts),
        "resolution_rate": round(resolved / total * 100, 1) if total else 0.0,
    }


@router.get("/config")
def public_config(db: Session = Depends(get_db), user: User | None = Depends(get_optional_user)):
    configs = all_configs(db)
    return {
        "branding": configs.get("branding", {}),
        "ai": {
            "image_model": configs["ai"].get("image_model"),
            "text_model": configs["ai"].get("text_model"),
            "classification_threshold": configs["ai"].get("classification_threshold"),
            "runtime": ai_status(),
        },
    }
