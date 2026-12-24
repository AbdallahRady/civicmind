from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import client_ip, get_current_user, touch_login
from app.api.serializers import user_self
from app.core.security import create_access_token, decode_token, hash_password, verify_password
from app.db.session import get_db
from app.models.notification import NotificationRecord
from app.models.report import Report
from app.models.token import TokenBlocklist
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserUpdateRequest
from app.services.audit import record_audit
from app.services.notify import notify

router = APIRouter()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    existing = db.execute(select(User).where(func.lower(User.email) == payload.email.lower())).scalars().first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role="citizen",
        preferred_language=payload.preferred_language,
        district=payload.district,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token, _jti, expires = create_access_token(str(user.id), user.role)
    record_audit(db, action="auth.register", entity_type="user", entity_id=user.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"email": user.email})
    notify(
        db,
        user_id=user.id,
        type="welcome",
        title_ar="مرحباً بك في سِڤيك مند",
        title_en="Welcome to CivicMind",
        body_ar="يمكنك الآن الإبلاغ عن مشكلات مدينتك ومتابعة حالتها خطوة بخطوة.",
        body_en="You can now report problems in your city and follow each one as it moves through review.",
    )
    return TokenResponse(access_token=token, expires_at=expires.isoformat(), user=user_self(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.execute(select(User).where(func.lower(User.email) == payload.email.lower())).scalars().first()
    if user is None or not verify_password(payload.password, user.password_hash):
        record_audit(db, action="auth.login_failed", entity_type="user", entity_id=None, request=request,
                     details={"email": payload.email, "ip": client_ip(request)})
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account is disabled")

    token, _jti, expires = create_access_token(str(user.id), user.role)
    touch_login(db, user)
    record_audit(db, action="auth.login", entity_type="user", entity_id=user.id, actor_id=user.id,
                 actor_role=user.role, request=request)
    return TokenResponse(access_token=token, expires_at=expires.isoformat(), user=user_self(user))


@router.post("/logout")
def logout(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    header = request.headers.get("authorization", "")
    token = header.split(" ", 1)[1] if " " in header else ""
    if token:
        try:
            payload = decode_token(token)
            db.add(
                TokenBlocklist(
                    jti=payload.get("jti", ""),
                    user_id=user.id,
                    expires_at=datetime.fromtimestamp(payload.get("exp", 0), tz=timezone.utc),
                )
            )
            db.commit()
        except Exception:
            pass
    record_audit(db, action="auth.logout", entity_type="user", entity_id=user.id, actor_id=user.id,
                 actor_role=user.role, request=request)
    return {"detail": "Signed out"}


@router.get("/me")
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    total = db.execute(select(func.count(Report.id)).where(Report.user_id == user.id, Report.deleted_at.is_(None))).scalar() or 0
    open_count = db.execute(
        select(func.count(Report.id)).where(
            Report.user_id == user.id,
            Report.deleted_at.is_(None),
            Report.status.in_(["submitted", "under_review", "verified", "in_progress"]),
        )
    ).scalar() or 0
    resolved = db.execute(
        select(func.count(Report.id)).where(Report.user_id == user.id, Report.status == "resolved")
    ).scalar() or 0
    unread = db.execute(
        select(func.count(NotificationRecord.id)).where(
            NotificationRecord.user_id == user.id, NotificationRecord.is_read.is_(False)
        )
    ).scalar() or 0
    data = user_self(user)
    data["stats"] = {"total": int(total), "open": int(open_count), "resolved": int(resolved), "unread_notifications": int(unread)}
    return data


@router.patch("/me")
def update_me(payload: UserUpdateRequest, request: Request, user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    changes = payload.model_dump(exclude_unset=True)
    if "password" in changes and changes["password"]:
        user.password_hash = hash_password(changes.pop("password"))
    for field in ("full_name", "preferred_language", "phone", "district", "notifications_email"):
        if field in changes and changes[field] is not None:
            setattr(user, field, changes[field])
    db.commit()
    record_audit(db, action="user.update_profile", entity_type="user", entity_id=user.id, actor_id=user.id,
                 actor_role=user.role, request=request, details={"fields": list(changes)})
    return user_self(user)
