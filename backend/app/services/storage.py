"""Secure image upload handling: magic-byte checks, size limits, re-encoding."""
from __future__ import annotations

import hashlib
import io
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.core.config import settings

ALLOWED = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
MAGIC = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
}


class UploadError(ValueError):
    pass


@dataclass
class StoredImage:
    storage_path: str
    mime_type: str
    file_size: int
    width: int
    height: int
    sha256: str


def sniff_mime(data: bytes) -> str | None:
    for magic, mime in MAGIC.items():
        if data.startswith(magic):
            return mime
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def store_image(data: bytes, original_name: str) -> StoredImage:
    if not data:
        raise UploadError("Empty file")
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise UploadError(f"File larger than {settings.max_upload_mb} MB")

    mime = sniff_mime(data)
    if mime not in ALLOWED:
        raise UploadError("Only JPEG, PNG or WEBP images are accepted")

    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise UploadError("Corrupted or unreadable image") from exc

    if image.width < 200 or image.height < 200:
        raise UploadError("Image must be at least 200x200 pixels")
    if image.width * image.height > 40_000_000:
        raise UploadError("Image resolution too large")

    image = image.convert("RGB")
    if max(image.size) > settings.max_image_side:
        ratio = settings.max_image_side / max(image.size)
        image = image.resize((int(image.width * ratio), int(image.height * ratio)), Image.LANCZOS)

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=88, optimize=True)  # strips EXIF/GPS
    payload = buffer.getvalue()

    digest = hashlib.sha256(payload).hexdigest()
    now = datetime.now(timezone.utc)
    relative = Path("reports") / f"{now:%Y}" / f"{now:%m}" / f"{uuid.uuid4().hex}.jpg"
    target = settings.storage_dir / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(payload)

    return StoredImage(
        storage_path=str(relative),
        mime_type="image/jpeg",
        file_size=len(payload),
        width=image.width,
        height=image.height,
        sha256=digest,
    )


def absolute_path(storage_path: str) -> Path:
    return settings.storage_dir / storage_path
