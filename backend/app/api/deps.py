from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Iterable

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.db.session import get_db
from app.models.token import TokenBlocklist
from app.models.user import User

bearer = HTTPBearer(auto_error=False)


def _user_from_token(db: Session, token: str) -> User | None:
    try:
        payload = decode_token(token)
    except Exception:
        return None
    jti = payload.get("jti")
    if jti:
        blocked = db.execute(select(TokenBlocklist).where(TokenBlocklist.jti == jti)).scalars().first()
        if blocked is not None:
            return None
    user_id = payload.get("sub")
    if not user_id:
        return None
    user = db.get(User, uuid.UUID(user_id))
    if user is None or not user.is_active:
        return None
    return user


def get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    token = credentials.credentials if credentials else request.headers.get("x-api-key")
    if not token:
        return None
    return _user_from_token(db, token)


def get_current_user(
    user: User | None = Depends(get_optional_user),
) -> User:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*roles: Iterable[str]):
    allowed = set(roles)

    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return dependency


require_admin = require_roles("admin")
require_staff = require_roles("reviewer", "admin")


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def touch_login(db: Session, user: User) -> None:
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
