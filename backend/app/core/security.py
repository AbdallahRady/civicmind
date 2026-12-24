"""Password hashing and JWT issuing/validation."""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings

_PBKDF2_ROUNDS = 260_000


def hash_password(password: str) -> str:
    """PBKDF2-HMAC-SHA256. bcrypt is used when the library is present."""
    try:  # pragma: no cover - depends on optional dependency
        import bcrypt

        return "bcrypt$" + bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode()
    except Exception:
        salt = secrets.token_bytes(16)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ROUNDS)
        return "pbkdf2_sha256${}${}${}".format(
            _PBKDF2_ROUNDS, base64.b64encode(salt).decode(), base64.b64encode(digest).decode()
        )


def verify_password(password: str, stored: str) -> bool:
    try:
        if stored.startswith("bcrypt$"):
            import bcrypt

            return bcrypt.checkpw(password.encode("utf-8"), stored[len("bcrypt$"):].encode())
        if stored.startswith("pbkdf2_sha256$"):
            _, rounds, salt_b64, digest_b64 = stored.split("$")
            digest = hashlib.pbkdf2_hmac(
                "sha256", password.encode("utf-8"), base64.b64decode(salt_b64), int(rounds)
            )
            return hmac.compare_digest(digest, base64.b64decode(digest_b64))
    except Exception:
        return False
    return False


def create_access_token(user_id: str, role: str) -> tuple[str, str, datetime]:
    expires = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    jti = uuid.uuid4().hex
    payload = {"sub": str(user_id), "role": role, "jti": jti, "exp": expires, "iat": datetime.now(timezone.utc)}
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)
    return token, jti, expires


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
