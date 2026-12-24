"""Lazy, process-wide model runtime.

CLIP (zero-shot image classification + image embeddings) and a multilingual
sentence-transformer (text embeddings) are loaded on first use, once per process.
Nothing here runs on the API request path: only the AI worker (RQ or the inline
worker thread) calls into it.
"""
from __future__ import annotations

import logging
import os
import threading
from dataclasses import dataclass

from app.core.config import settings

log = logging.getLogger("civicmind.ai")

_lock = threading.Lock()


class AIUnavailable(RuntimeError):
    pass


@dataclass
class ClipBundle:
    model: object
    preprocess: object
    tokenizer: object
    name: str
    pretrained: str

    @property
    def version(self) -> str:
        return f"{self.name}/{self.pretrained}"


_clip: ClipBundle | None = None
_clip_failed: str | None = None
_text_model = None
_text_failed: str | None = None


def _configure_cache() -> None:
    if settings.ai_model_dir:
        os.environ.setdefault("HF_HOME", settings.ai_model_dir)
        os.environ.setdefault("OPEN_CLIP_CACHE_DIR", settings.ai_model_dir)


def get_clip() -> ClipBundle:
    global _clip, _clip_failed
    if _clip is not None:
        return _clip
    if _clip_failed:
        raise AIUnavailable(_clip_failed)
    with _lock:
        if _clip is not None:
            return _clip
        try:
            import open_clip
            import torch

            _configure_cache()
            log.info("loading CLIP %s/%s", settings.ai_image_model, settings.ai_image_pretrained)
            model, _, preprocess = open_clip.create_model_and_transforms(
                settings.ai_image_model, pretrained=settings.ai_image_pretrained, device=settings.ai_device
            )
            model.eval()
            tokenizer = open_clip.get_tokenizer(settings.ai_image_model)
            torch.set_grad_enabled(False)
            _clip = ClipBundle(
                model=model,
                preprocess=preprocess,
                tokenizer=tokenizer,
                name=settings.ai_image_model,
                pretrained=settings.ai_image_pretrained,
            )
            return _clip
        except Exception as exc:  # pragma: no cover - depends on runtime env
            _clip_failed = f"CLIP unavailable: {exc}"
            log.exception("CLIP load failed")
            raise AIUnavailable(_clip_failed) from exc


def get_text_model():
    global _text_model, _text_failed
    if _text_model is not None:
        return _text_model
    if _text_failed:
        raise AIUnavailable(_text_failed)
    with _lock:
        if _text_model is not None:
            return _text_model
        try:
            from sentence_transformers import SentenceTransformer

            _configure_cache()
            log.info("loading text model %s", settings.ai_text_model)
            _text_model = SentenceTransformer(settings.ai_text_model, device=settings.ai_device)
            return _text_model
        except Exception as exc:  # pragma: no cover
            _text_failed = f"Text embedding model unavailable: {exc}"
            log.exception("text model load failed")
            raise AIUnavailable(_text_failed) from exc


def status() -> dict:
    return {
        "clip_loaded": _clip is not None,
        "clip_error": _clip_failed,
        "text_model_loaded": _text_model is not None,
        "text_model_error": _text_failed,
        "image_model": settings.ai_image_model,
        "image_pretrained": settings.ai_image_pretrained,
        "text_model": settings.ai_text_model,
        "device": settings.ai_device,
    }
