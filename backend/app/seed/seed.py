"""Seed the Minya pilot city with realistic, AI-processed reports.

Run with `python -m app.seed` (see `--help`). Idempotent: it will not duplicate data
unless `--reset` is passed.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageEnhance
from sqlalchemy import func, select

from app.core.config import settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import SessionLocal, engine
from app.models.ai import AIPrediction, ReportEmbedding
from app.models.audit import AuditLog
from app.models.category import IssueCategory
from app.models.city import City
from app.models.notification import NotificationRecord
from app.models.report import Report, ReportImage
from app.models.review import ReviewAction
from app.models.user import User
from app.seed.data import (
    ADMIN, ADMIN_PASSWORD, CATEGORIES, CITIZENS, DEMO_CITIZEN, DEMO_PASSWORD, HOTSPOTS,
    REVIEWERS, STAFF_PASSWORD, TEMPLATES,
)
from app.services.ai.classifier import classify_image
from app.services.ai.duplicates import find_candidates
from app.services.ai.embeddings import embed_image, embed_text_batch
from app.services.ai.priority import compute_priority
from app.services.geo import nearest_area
from app.services.places import AREAS, PILOT_CITY
from app.services.settings_service import get_config

ASSET_DIR = Path(__file__).resolve().parents[2] / "seed_assets" / "raw"
SEED_UPLOAD_DIR = settings.storage_dir / "seed"

rng = random.Random(20261224)


def now() -> datetime:
    return datetime.now(timezone.utc)


def make_variant(source: Path, target: Path) -> tuple[int, int]:
    image = Image.open(source).convert("RGB")
    width, height = image.size
    crop_ratio = rng.uniform(0.82, 1.0)
    new_w, new_h = int(width * crop_ratio), int(height * crop_ratio)
    left = rng.randint(0, max(0, width - new_w))
    top = rng.randint(0, max(0, height - new_h))
    image = image.crop((left, top, left + new_w, top + new_h))
    scale = 1000 / max(image.size)
    if scale < 1:
        image = image.resize((int(image.width * scale), int(image.height * scale)), Image.LANCZOS)
    image = ImageEnhance.Brightness(image).enhance(rng.uniform(0.9, 1.12))
    image = ImageEnhance.Color(image).enhance(rng.uniform(0.9, 1.1))
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, "JPEG", quality=86, optimize=True)
    return image.size


def image_pool() -> dict[str, list[Path]]:
    mapping = {
        "road_damage": "road_damage", "waste_accumulation": "waste", "street_lighting": "lighting",
        "water_leakage": "water", "sidewalk_damage": "sidewalk", "other": "other",
    }
    return {slug: sorted(ASSET_DIR.glob(f"{folder}_*.jpg")) for slug, folder in mapping.items()}


def create_users(db) -> dict[str, User]:
    users: dict[str, User] = {}

    def upsert(name: str, email: str, password: str, role: str, phone: str | None, district: str | None,
               language: str = "ar") -> User:
        user = db.execute(select(User).where(User.email == email)).scalars().first()
        if user is None:
            user = User(
                full_name=name, email=email, phone=phone, password_hash=hash_password(password), role=role,
                preferred_language=language, district=district,
            )
            db.add(user)
            db.flush()
        return user

    users["admin"] = upsert(ADMIN[0], ADMIN[1], ADMIN_PASSWORD, "admin", ADMIN[2], "Minya City Center", "en")
    for index, (name, email, phone) in enumerate(REVIEWERS):
        users[f"reviewer{index + 1}"] = upsert(name, email, STAFF_PASSWORD, "reviewer", phone, "Minya City Center",
                                               "ar" if index == 0 else "en")
    users["citizen_demo"] = upsert(DEMO_CITIZEN[0], DEMO_CITIZEN[1], DEMO_PASSWORD, "citizen", DEMO_CITIZEN[2],
                                   DEMO_CITIZEN[3], "ar")
    for index, (name, email, phone, district) in enumerate(CITIZENS):
        users[f"citizen{index}"] = upsert(name, email, DEMO_PASSWORD, "citizen", phone, district,
                                          "ar" if index % 3 else "en")
    db.commit()
    return users


def create_city_and_categories(db) -> tuple[City, dict[str, IssueCategory]]:
    city = db.execute(select(City).where(City.name_en == PILOT_CITY["name_en"])).scalars().first()
    if city is None:
        city = City(
            name_ar=PILOT_CITY["name_ar"], name_en=PILOT_CITY["name_en"], country=PILOT_CITY["country"],
            boundary=PILOT_CITY["boundary"], center_lat=PILOT_CITY["center_lat"], center_lon=PILOT_CITY["center_lon"],
            default_zoom=PILOT_CITY["default_zoom"], timezone=PILOT_CITY["timezone"],
        )
        db.add(city)
        db.flush()
    categories: dict[str, IssueCategory] = {}
    for spec in CATEGORIES:
        category = db.execute(select(IssueCategory).where(IssueCategory.slug == spec["slug"])).scalars().first()
        if category is None:
            category = IssueCategory(**spec)
            db.add(category)
        else:
            for key, value in spec.items():
                setattr(category, key, value)
        db.flush()
        categories[spec["slug"]] = category
    db.commit()
    return city, categories


def choose_status(days_ago: float) -> str:
    if days_ago > 60:
        return rng.choices(["resolved", "verified", "in_progress", "rejected", "duplicate", "under_review"],
                           weights=[62, 10, 12, 7, 4, 5])[0]
    if days_ago > 20:
        return rng.choices(["resolved", "verified", "in_progress", "under_review", "submitted"],
                           weights=[32, 22, 16, 20, 10])[0]
    return rng.choices(["submitted", "under_review", "verified", "in_progress"], weights=[42, 30, 18, 10])[0]


def build_reports(db, city, categories, users, target: int) -> list[Report]:
    pool = image_pool()
    citizens = [u for key, u in users.items() if u.role == "citizen"]
    demo = users["citizen_demo"]
    specs: list[dict] = []

    def add(lat, lon, category_slug, days_ago, template_index=None, user=None):
        templates = TEMPLATES[category_slug]
        template = templates[(template_index if template_index is not None else rng.randrange(len(templates))) % len(templates)]
        specs.append({"lat": lat, "lon": lon, "category": category_slug, "days_ago": days_ago,
                      "template": template, "user": user or rng.choice(citizens)})

    for hotspot in HOTSPOTS:
        for _ in range(hotspot["count"]):
            add(hotspot["lat"] + rng.gauss(0, 0.0009), hotspot["lon"] + rng.gauss(0, 0.0009),
                hotspot["category"] if rng.random() < 0.7 else rng.choice(list(TEMPLATES)),
                rng.uniform(0, 110))

    for _ in range(12):  # genuine near-duplicate pairs
        hotspot = rng.choice(HOTSPOTS)
        category = hotspot["category"]
        template_index = rng.randrange(len(TEMPLATES[category]))
        base_days = rng.uniform(5, 90)
        lat = hotspot["lat"] + rng.gauss(0, 0.0006)
        lon = hotspot["lon"] + rng.gauss(0, 0.0006)
        add(lat, lon, category, base_days, template_index, user=demo if rng.random() < 0.35 else None)
        specs.append({
            "lat": lat + rng.uniform(-0.0006, 0.0006),
            "lon": lon + rng.uniform(-0.0006, 0.0006),
            "category": category,
            "days_ago": base_days - rng.uniform(1, 5),
            "template": TEMPLATES[category][template_index],
            "user": rng.choice(citizens),
        })

    remaining = max(0, target - len(specs))
    for _ in range(remaining):
        area = rng.choice(AREAS)
        add(area["lat"] + rng.gauss(0, 0.004), area["lon"] + rng.gauss(0, 0.004),
            rng.choices(list(TEMPLATES), weights=[30, 22, 15, 12, 13, 8])[0], rng.uniform(0, 240))

    for _ in range(6):
        area = rng.choice(AREAS[:5])
        add(area["lat"] + rng.gauss(0, 0.002), area["lon"] + rng.gauss(0, 0.002),
            rng.choice(list(TEMPLATES)), rng.uniform(0, 3))

    missing_photos = not any(pool.values())
    if missing_photos:
        print("  ! no seed photos found: run scripts/fetch_seed_assets.py to attach images", flush=True)

    reports: list[Report] = []
    year = now().year
    for index, spec in enumerate(specs):
        created = now() - timedelta(days=spec["days_ago"], hours=rng.uniform(0, 23), minutes=rng.uniform(0, 59))
        category = categories[spec["category"]]
        ar = rng.random() < 0.62
        title, description = spec["template"]["ar"] if ar else spec["template"]["en"]
        status = choose_status(spec["days_ago"])
        severity = int(max(1, min(5, round(category.base_severity + rng.choice([-1, 0, 0, 1])))))
        report = Report(
            reference=f"MIN-{year}-{index + 1:05d}",
            user_id=spec["user"].id,
            city_id=city.id,
            category_id=category.id,
            title=title,
            description=description,
            language="ar" if ar else "en",
            latitude=round(spec["lat"], 6),
            longitude=round(spec["lon"], 6),
            location=(round(spec["lat"], 6), round(spec["lon"], 6)),
            district=nearest_area(spec["lat"], spec["lon"], AREAS),
            status=status,
            severity=severity,
            affected_area_m2=round(rng.uniform(15, 900), 1),
            created_at=created,
            updated_at=created + timedelta(days=rng.uniform(0, 2)),
        )
        if status == "resolved":
            report.resolved_at = created + timedelta(days=rng.uniform(2, 21))
        db.add(report)
        db.flush()

        if missing_photos:
            reports.append(report)
            if index % 40 == 0:
                db.commit()
                print(f"  ... {index} reports", flush=True)
            continue

        source = rng.choice(pool[spec["category"]])
        target_path = SEED_UPLOAD_DIR / f"{report.id}.jpg"
        width, height = make_variant(source, target_path)
        db.add(ReportImage(
            report_id=report.id,
            storage_path=str(target_path.relative_to(settings.storage_dir)),
            mime_type="image/jpeg",
            file_size=target_path.stat().st_size,
            width=width,
            height=height,
            sha256=f"{report.id}".replace("-", "")[:32],
            uploaded_at=created,
        ))
        reports.append(report)
        if index % 40 == 0:
            db.commit()
            print(f"  ... {index} reports", flush=True)
    db.commit()
    return reports


def score_priorities(db, reports: list[Report], categories) -> None:
    cfg = get_config(db, "priority")
    base_by_id = {c.id: c.base_severity for c in categories.values()}
    for index, report in enumerate(reports):
        breakdown = compute_priority(db, report, base_severity=base_by_id.get(report.category_id, 3.0), cfg=cfg)
        report.priority_score = breakdown["score"]
        report.priority_breakdown = json.dumps(breakdown, ensure_ascii=False)
        if index % 60 == 0:
            db.commit()
    db.commit()


def run_ai(db, reports: list[Report], categories) -> None:
    prompts = {slug: category.clip_prompt for slug, category in categories.items()}
    threshold = float(get_config(db, "ai").get("classification_threshold", 0.45))
    print(f"  computing text embeddings for {len(reports)} reports", flush=True)
    started = time.time()
    vectors = embed_text_batch([f"{r.title}. {r.description}" for r in reports])
    print(f"  text embeddings done in {time.time() - started:.1f}s", flush=True)

    for index, (report, vector) in enumerate(zip(reports, vectors)):
        image = report.images[0] if report.images else None
        prediction_data = None
        image_vector = None
        if image is not None:
            path = settings.storage_dir / image.storage_path
            try:
                prediction_data = classify_image(path, prompts)
                image_vector = embed_image(path)
            except Exception as exc:  # pragma: no cover
                print(f"  ! AI failed for {report.reference}: {exc}", flush=True)
        if prediction_data:
            db.add(AIPrediction(
                report_id=report.id,
                model_name=prediction_data["model_name"],
                model_version=prediction_data["model_version"],
                predicted_category=prediction_data["predicted_category"],
                confidence=prediction_data["confidence"],
                all_scores=json.dumps(prediction_data["scores"]),
                processing_status="completed",
                threshold=threshold,
                requires_review=prediction_data["confidence"] < threshold,
                latency_ms=prediction_data["latency_ms"],
                created_at=report.created_at + timedelta(minutes=2),
            ))
            report.ai_review_required = prediction_data["confidence"] < threshold
        db.add(ReportEmbedding(
            report_id=report.id,
            text_model=settings.ai_text_model,
            text_vector=json.dumps(vector),
            image_model=settings.ai_image_model if image_vector else None,
            image_vector=json.dumps(image_vector) if image_vector else None,
            updated_at=report.created_at + timedelta(minutes=3),
        ))
        if index % 25 == 0:
            db.commit()
            print(f"  ... AI {index}/{len(reports)}", flush=True)
    db.commit()


def add_review_history(db, reports: list[Report], users) -> None:
    reviewers = [users["reviewer1"], users["reviewer2"]]
    for report in reports:
        if report.status == "submitted":
            continue
        reviewer = rng.choice(reviewers)
        base = report.created_at + timedelta(days=rng.uniform(0.5, 2.5))
        db.add(ReviewAction(report_id=report.id, reviewer_id=reviewer.id, action="verify", from_status="submitted",
                            to_status="verified",
                            notes="تم التحقق من البلاغ ومطابقته للموقع." if rng.random() < 0.5 else "Verified on site.",
                            created_at=base))
        if report.status in {"resolved", "in_progress"}:
            db.add(ReviewAction(report_id=report.id, reviewer_id=reviewer.id, action="status_change",
                                from_status="verified", to_status="in_progress",
                                notes="تم إحالة البلاغ للجهة المختصة.",
                                created_at=base + timedelta(days=rng.uniform(1, 4))))
        if report.status == "resolved":
            db.add(ReviewAction(report_id=report.id, reviewer_id=reviewer.id, action="status_change",
                                from_status="in_progress", to_status="resolved",
                                notes="تمت المعالجة وإغلاق البلاغ.",
                                created_at=report.resolved_at or base + timedelta(days=6)))
        if report.status == "rejected":
            db.add(ReviewAction(report_id=report.id, reviewer_id=reviewer.id, action="reject",
                                from_status="submitted", to_status="rejected",
                                notes="لا يمكن التحقق من الموقع." if rng.random() < 0.5 else "Not verifiable.",
                                created_at=base))
    db.commit()


def add_notifications(db, reports: list[Report]) -> None:
    for report in rng.sample(reports, min(60, len(reports))):
        db.add(NotificationRecord(
            user_id=report.user_id, report_id=report.id, type="status_change",
            title_ar=f"تحديث حالة البلاغ {report.reference}",
            title_en=f"Report {report.reference} updated",
            body_ar=f"تم تحديث حالة بلاغك إلى «{report.status}».",
            body_en=f"Your report status is now \"{report.status}\".",
            is_read=rng.random() < 0.55,
            created_at=report.created_at + timedelta(days=rng.uniform(1, 6)),
        ))
    db.commit()


def add_duplicates(db, reports: list[Report]) -> int:
    print("  detecting duplicates", flush=True)
    recent = [r for r in reports if (now() - r.created_at).days <= 120]
    created = 0
    for report in recent:
        created += len(find_candidates(db, report))
    return created


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed the CivicMind pilot city")
    parser.add_argument("--reports", type=int, default=210)
    parser.add_argument("--reset", action="store_true", help="drop and recreate every table first")
    parser.add_argument("--skip-ai", action="store_true", help="skip CLIP/embeddings (fast structural seed)")
    args = parser.parse_args(argv)

    if args.reset:
        print("Dropping all tables")
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        existing = db.execute(select(func.count(Report.id))).scalar() or 0
        if existing and not args.reset:
            print(f"Database already has {existing} reports; nothing to do (use --reset to rebuild).")
            return 0

        print("Seeding users, city and categories")
        users = create_users(db)
        city, categories = create_city_and_categories(db)

        print(f"Seeding {args.reports} reports with images")
        reports = build_reports(db, city, categories, users, args.reports)

        print("Scoring priorities")
        score_priorities(db, reports, categories)

        if not args.skip_ai:
            print("Running the AI layer (CLIP classification + embeddings)")
            run_ai(db, reports, categories)

        print("Adding review history and notifications")
        add_review_history(db, reports, users)
        add_notifications(db, reports)

        if not args.skip_ai:
            count = add_duplicates(db, reports)
            print(f"  {count} duplicate suggestions stored")

        db.add(AuditLog(action="seed.completed", entity_type="system", entity_id="seed", actor_role="system",
                        details=json.dumps({"reports": len(reports), "ai": not args.skip_ai})))
        db.commit()

        print("\nSeed complete")
        print(f"  city:     {city.name_en} / {city.name_ar}")
        print(f"  reports:  {len(reports)}")
        print(f"  admin:    {ADMIN[1]} / {ADMIN_PASSWORD}")
        print(f"  reviewer: {REVIEWERS[0][1]} / {STAFF_PASSWORD}")
        print(f"  citizen:  {DEMO_CITIZEN[1]} / {DEMO_PASSWORD}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
