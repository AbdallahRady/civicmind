from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status as http_status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_optional_user, require_staff
from app.api.serializers import load_duplicates, report_card, report_detail, review_history
from app.db.session import get_db
from app.models.category import IssueCategory
from app.models.city import City
from app.models.report import Report, ReportImage
from app.models.user import User
from app.schemas.report import ReportCreateRequest, ReportUpdateRequest, ReviewDecisionRequest
from app.services.ai.priority import compute_priority
from app.services.audit import record_audit
from app.services.geo import nearest_area
from app.services.jobs import enqueue_report_pipeline
from app.services.notify import notify
from app.services.places import AREAS
from app.services.review import apply_review
from app.services.settings_service import get_config
from app.services.storage import UploadError, store_image

router = APIRouter()

MAX_PAGE_SIZE = 500


def _resolve_city(db: Session, city_id: str | None) -> City:
    if city_id:
        city = db.get(City, uuid.UUID(city_id))
        if city is None:
            raise HTTPException(status_code=404, detail="City not found")
        return city
    city = db.execute(select(City).where(City.is_active.is_(True))).scalars().first()
    if city is None:
        raise HTTPException(status_code=500, detail="No active pilot city configured")
    return city


def _resolve_category(db: Session, category_id: str | None, slug: str | None) -> IssueCategory:
    category = None
    if category_id:
        category = db.get(IssueCategory, uuid.UUID(category_id))
    elif slug:
        category = db.execute(select(IssueCategory).where(IssueCategory.slug == slug)).scalars().first()
    if category is None:
        raise HTTPException(status_code=400, detail="A valid category_id or category_slug is required")
    if not category.is_active:
        raise HTTPException(status_code=400, detail="Category is not active")
    return category


def _next_reference(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"MIN-{year}-"
    count = db.execute(select(func.count(Report.id)).where(Report.reference.like(f"{prefix}%"))).scalar() or 0
    return f"{prefix}{count + 1:05d}"


def _can_edit(report: Report, user: User) -> bool:
    if user.role == "admin":
        return True
    if user.role == "reviewer":
        return True
    return report.user_id == user.id and report.status in {"submitted", "under_review"}


def _apply_filters(stmt, *, status_list, category, district, search, days, bbox, min_priority, review_required,
                   mine_user: User | None, city_id):
    if status_list:
        stmt = stmt.where(Report.status.in_(status_list))
    if category:
        stmt = stmt.join(IssueCategory, IssueCategory.id == Report.category_id).where(IssueCategory.slug == category)
    if district:
        stmt = stmt.where(Report.district == district)
    if search:
        pattern = f"%{search.lower()}%"
        stmt = stmt.where(
            or_(func.lower(Report.title).like(pattern), func.lower(Report.description).like(pattern),
                func.lower(Report.reference).like(pattern))
        )
    if days:
        stmt = stmt.where(Report.created_at >= datetime.now(timezone.utc) - timedelta(days=days))
    if bbox:
        try:
            min_lat, min_lon, max_lat, max_lon = [float(x) for x in bbox.split(",")]
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="bbox must be minLat,minLon,maxLat,maxLon") from exc
        stmt = stmt.where(Report.latitude.between(min_lat, max_lat), Report.longitude.between(min_lon, max_lon))
    if min_priority is not None:
        stmt = stmt.where(Report.priority_score >= min_priority)
    if review_required is not None:
        stmt = stmt.where(Report.ai_review_required.is_(review_required))
    if mine_user is not None:
        stmt = stmt.where(Report.user_id == mine_user.id)
    if city_id:
        stmt = stmt.where(Report.city_id == city_id)
    return stmt


@router.post("", status_code=http_status.HTTP_201_CREATED)
def create_report(
    payload: ReportCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    city = _resolve_city(db, payload.city_id)
    category = _resolve_category(db, payload.category_id, payload.category_slug)
    district = payload.district or nearest_area(payload.latitude, payload.longitude, AREAS)

    report = Report(
        reference=_next_reference(db),
        user_id=user.id,
        city_id=city.id,
        category_id=category.id,
        title=payload.title,
        description=payload.description,
        language=payload.language,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=(payload.latitude, payload.longitude),
        district=district,
        address_text=payload.address_text,
        status="submitted",
        severity=payload.severity,
        affected_area_m2=payload.affected_area_m2,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    breakdown = compute_priority(db, report, base_severity=category.base_severity, cfg=get_config(db, "priority"))
    report.priority_score = breakdown["score"]
    import json as _json

    report.priority_breakdown = _json.dumps(breakdown, ensure_ascii=False)
    db.commit()

    job = enqueue_report_pipeline(db, report.id)

    record_audit(db, action="report.create", entity_type="report", entity_id=report.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"reference": report.reference, "category": category.slug})
    notify(
        db, user_id=user.id, report_id=report.id, type="report_received",
        title_ar=f"تم استلام البلاغ {report.reference}",
        title_en=f"Report {report.reference} received",
        body_ar="جارٍ تحليل الصورة والبحث عن بلاغات مشابهة. ستصلك النتيجة قريباً.",
        body_en="We are analysing the photo and looking for similar reports. You will hear back shortly.",
    )
    detail = report_detail(report, user, duplicates=[], review_history=[])
    detail["ai_job_id"] = str(job.id)
    return detail


@router.get("")
def list_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=MAX_PAGE_SIZE),
    status: list[str] | None = Query(None),
    category: str | None = None,
    district: str | None = None,
    search: str | None = None,
    days: int | None = Query(None, ge=1, le=3650),
    bbox: str | None = None,
    min_priority: float | None = None,
    review_required: bool | None = None,
    mine: bool = False,
    city_id: str | None = None,
    sort: str = Query("recent", pattern="^(recent|oldest|priority)$"),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    stmt = select(Report).where(Report.deleted_at.is_(None))
    stmt = _apply_filters(
        stmt, status_list=status, category=category, district=district, search=search, days=days, bbox=bbox,
        min_priority=min_priority, review_required=review_required,
        mine_user=viewer if mine else None, city_id=uuid.UUID(city_id) if city_id else None,
    )
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = int(db.execute(count_stmt).scalar() or 0)

    if sort == "priority":
        stmt = stmt.order_by(Report.priority_score.desc(), Report.created_at.desc())
    elif sort == "oldest":
        stmt = stmt.order_by(Report.created_at.asc())
    else:
        stmt = stmt.order_by(Report.created_at.desc())

    rows = db.execute(stmt.offset((page - 1) * page_size).limit(page_size)).scalars().all()
    return {
        "items": [report_card(r, viewer) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": (total + page_size - 1) // page_size,
    }


@router.get("/{report_id}")
def get_report(report_id: uuid.UUID, viewer: User | None = Depends(get_optional_user), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    is_staff = viewer is not None and viewer.role in {"reviewer", "admin"}
    duplicates = load_duplicates(db, report) if (is_staff or (viewer and viewer.id == report.user_id)) else []
    return report_detail(report, viewer, duplicates=duplicates, review_history=review_history(db, report))


@router.patch("/{report_id}")
def update_report(
    report_id: uuid.UUID,
    payload: ReportUpdateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    if not _can_edit(report, user):
        raise HTTPException(status_code=403, detail="You cannot edit this report")

    changes = payload.model_dump(exclude_unset=True)
    if "category_id" in changes and changes["category_id"]:
        category = _resolve_category(db, changes.pop("category_id"), None)
        report.category_id = category.id
    if "latitude" in changes or "longitude" in changes:
        report.latitude = changes.pop("latitude", report.latitude)
        report.longitude = changes.pop("longitude", report.longitude)
        report.location = (report.latitude, report.longitude)
        if not report.district:
            report.district = nearest_area(report.latitude, report.longitude, AREAS)
    for field in ("title", "description", "severity", "affected_area_m2", "address_text"):
        if field in changes and changes[field] is not None:
            setattr(report, field, changes[field])
    report.updated_at = datetime.now(timezone.utc)
    db.commit()

    if user.role in {"reviewer", "admin"}:
        breakdown = compute_priority(db, report, base_severity=report.category.base_severity, cfg=get_config(db, "priority"))
        import json as _json

        report.priority_score = breakdown["score"]
        report.priority_breakdown = _json.dumps(breakdown, ensure_ascii=False)
        db.commit()

    record_audit(db, action="report.update", entity_type="report", entity_id=report.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"fields": list(payload.model_dump(exclude_unset=True))})
    return report_detail(report, user, duplicates=load_duplicates(db, report), review_history=review_history(db, report))


@router.delete("/{report_id}", status_code=http_status.HTTP_200_OK)
def delete_report(
    report_id: uuid.UUID,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    if user.role != "admin" and not (report.user_id == user.id and report.status == "submitted"):
        raise HTTPException(status_code=403, detail="Only the owner (before review) or an administrator can delete")
    report.deleted_at = datetime.now(timezone.utc)
    db.commit()
    record_audit(db, action="report.delete", entity_type="report", entity_id=report.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"reference": report.reference})
    return {"detail": "Report deleted", "report_id": str(report.id)}


@router.post("/{report_id}/images", status_code=http_status.HTTP_201_CREATED)
async def upload_image(
    report_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    if not _can_edit(report, user):
        raise HTTPException(status_code=403, detail="You cannot attach images to this report")

    data = await file.read()
    try:
        stored = store_image(data, file.filename or "upload")
    except UploadError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    image = ReportImage(
        report_id=report.id,
        storage_path=stored.storage_path,
        mime_type=stored.mime_type,
        file_size=stored.file_size,
        width=stored.width,
        height=stored.height,
        sha256=stored.sha256,
        uploaded_at=datetime.now(timezone.utc),
    )
    db.add(image)
    db.commit()
    db.refresh(image)

    job = enqueue_report_pipeline(db, report.id)
    record_audit(db, action="report.image_upload", entity_type="report", entity_id=report.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"image_id": str(image.id), "bytes": stored.file_size})
    return {
        "id": str(image.id),
        "url": f"/media/{stored.storage_path}",
        "width": stored.width,
        "height": stored.height,
        "ai_job_id": str(job.id),
    }


@router.get("/{report_id}/similar")
def similar_reports(report_id: uuid.UUID, user: User = Depends(require_staff), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None or report.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"items": load_duplicates(db, report), "config": get_config(db, "duplicates")}


@router.post("/{report_id}/review")
def review_report(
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
