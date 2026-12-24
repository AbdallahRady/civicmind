from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.serializers import notification_dict
from app.db.session import get_db
from app.models.notification import NotificationRecord
from app.models.user import User

router = APIRouter()


@router.get("")
def list_notifications(
    lang: str = Query("en", pattern="^(ar|en)$"),
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(NotificationRecord).where(NotificationRecord.user_id == user.id)
    if unread_only:
        stmt = stmt.where(NotificationRecord.is_read.is_(False))
    rows = db.execute(stmt.order_by(NotificationRecord.created_at.desc()).limit(limit)).scalars().all()
    unread = db.execute(
        select(func.count(NotificationRecord.id)).where(
            NotificationRecord.user_id == user.id, NotificationRecord.is_read.is_(False)
        )
    ).scalar() or 0
    return {"items": [notification_dict(r, lang) for r in rows], "unread": int(unread)}


@router.post("/{notification_id}/read")
def mark_read(notification_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.get(NotificationRecord, notification_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found")
    if not record.is_read:
        from datetime import datetime, timezone

        record.is_read = True
        record.read_at = datetime.now(timezone.utc)
        db.commit()
    return {"detail": "read"}


@router.post("/read-all")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from datetime import datetime, timezone

    rows = db.execute(
        select(NotificationRecord).where(
            NotificationRecord.user_id == user.id, NotificationRecord.is_read.is_(False)
        )
    ).scalars().all()
    now = datetime.now(timezone.utc)
    for row in rows:
        row.is_read = True
        row.read_at = now
    db.commit()
    return {"detail": "read", "count": len(rows)}
