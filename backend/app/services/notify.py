"""Bilingual in-app notifications."""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.notification import NotificationRecord


def notify(
    db: Session,
    *,
    user_id: uuid.UUID,
    type: str,
    title_ar: str,
    title_en: str,
    body_ar: str,
    body_en: str,
    report_id: uuid.UUID | None = None,
    commit: bool = True,
) -> NotificationRecord:
    record = NotificationRecord(
        user_id=user_id,
        report_id=report_id,
        type=type,
        title_ar=title_ar,
        title_en=title_en,
        body_ar=body_ar,
        body_en=body_en,
    )
    db.add(record)
    if commit:
        db.commit()
    return record
