"""Zero-shot image classification with CLIP over the six civic categories."""
from __future__ import annotations

import time
from pathlib import Path

from app.services.ai.runtime import get_clip


def classify_image(path: Path, prompts: dict[str, str]) -> dict:
    """prompts: {category_slug: english clip prompt}. Returns scores + top prediction."""
    import torch
    from PIL import Image

    bundle = get_clip()
    started = time.perf_counter()
    slugs = list(prompts.keys())
    tokens = bundle.tokenizer([prompts[s] for s in slugs])

    with torch.no_grad():
        text_features = bundle.model.encode_text(tokens)
        text_features = text_features / text_features.norm(dim=-1, keepdim=True)
        image = Image.open(path).convert("RGB")
        tensor = bundle.preprocess(image).unsqueeze(0)
        image_features = bundle.model.encode_image(tensor)
        image_features = image_features / image_features.norm(dim=-1, keepdim=True)
        probs = (100.0 * image_features @ text_features.T).softmax(dim=-1)[0]

    scores = {slug: float(probs[i]) for i, slug in enumerate(slugs)}
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    return {
        "predicted_category": ranked[0][0],
        "confidence": round(ranked[0][1], 4),
        "scores": {k: round(v, 4) for k, v in ranked},
        "model_name": f"open_clip:{bundle.name}",
        "model_version": bundle.version,
        "latency_ms": int((time.perf_counter() - started) * 1000),
    }


def classify_text(description: str, prompts: dict[str, str]) -> dict:
    """No image available: compare the description against the category prompts
    with the multilingual text encoder. Lower confidence by design."""
    from app.services.ai.embeddings import embed_text_batch
    import numpy as np

    started = time.perf_counter()
    slugs = list(prompts.keys())
    texts = [description] + [prompts[s] for s in slugs]
    vectors = np.array(embed_text_batch(texts))
    query = vectors[0]
    matrix = vectors[1:]
    sims = matrix @ query
    exp = np.exp(sims * 12.0)
    probs = exp / exp.sum()
    scores = {slug: float(probs[i]) for i, slug in enumerate(slugs)}
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    from app.core.config import settings

    return {
        "predicted_category": ranked[0][0],
        "confidence": round(ranked[0][1] * 0.75, 4),  # text-only carries less weight
        "scores": {k: round(v, 4) for k, v in ranked},
        "model_name": "sentence-transformers:text-only",
        "model_version": settings.ai_text_model,
        "latency_ms": int((time.perf_counter() - started) * 1000),
    }
