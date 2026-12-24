"""Text and image embeddings."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from app.services.ai.runtime import get_clip, get_text_model


def embed_text_batch(texts: list[str]) -> list[list[float]]:
    model = get_text_model()
    vectors = model.encode(texts, normalize_embeddings=True, convert_to_numpy=True, batch_size=16)
    return [v.astype(float).tolist() for v in vectors]


def embed_text(text: str) -> list[float]:
    return embed_text_batch([text])[0]


def embed_image(path: Path) -> list[float]:
    import torch
    from PIL import Image

    bundle = get_clip()
    with torch.no_grad():
        image = Image.open(path).convert("RGB")
        tensor = bundle.preprocess(image).unsqueeze(0)
        features = bundle.model.encode_image(tensor)
        features = features / features.norm(dim=-1, keepdim=True)
    return features[0].detach().cpu().numpy().astype(float).tolist()


def cosine(a: list[float] | None, b: list[float] | None) -> float:
    if not a or not b:
        return 0.0
    va, vb = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0:
        return 0.0
    return float(np.dot(va, vb) / denom)


def loads(vector: str | None) -> list[float] | None:
    if not vector:
        return None
    try:
        return json.loads(vector)
    except json.JSONDecodeError:
        return None
