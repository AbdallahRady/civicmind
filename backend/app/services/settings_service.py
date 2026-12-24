"""Admin-editable runtime configuration stored in `app_settings`."""
from __future__ import annotations

import json
from typing import Any

from sqlalchemy.orm import Session

from app.models.setting import AppSetting

DEFAULT_CONFIG: dict[str, Any] = {
    "ai": {
        "enabled": True,
        "classification_threshold": 0.45,
        "image_model": "MobileCLIP2-S0",
        "text_model": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    },
    "duplicates": {
        "weights": {"geo": 0.30, "text": 0.25, "image": 0.25, "category": 0.10, "time": 0.10},
        "threshold": 0.60,
        "radius_m": 400,
        "time_window_days": 21,
        "max_candidates": 5,
    },
    "priority": {
        "weights": {"severity": 0.35, "frequency": 0.25, "affected_area": 0.20, "time": 0.20},
        "frequency_radius_m": 300,
        "frequency_window_days": 30,
        "frequency_cap": 12,
        "area_cap_m2": 1500,
        "time_horizon_days": 45,
    },
    "clustering": {"eps_m": 180, "min_samples": 3, "max_time_window_days": 120},
    "branding": {"pilot_city_en": "Minya", "pilot_city_ar": "المنيا"},
}


def get_config(db: Session, key: str) -> dict:
    row = db.get(AppSetting, key)
    base = json.loads(json.dumps(DEFAULT_CONFIG.get(key, {})))
    if row is None:
        return base
    try:
        stored = json.loads(row.value)
    except json.JSONDecodeError:
        return base
    if isinstance(base, dict) and isinstance(stored, dict):
        merged = {**base, **stored}
        for k, v in stored.items():
            if isinstance(v, dict) and isinstance(base.get(k), dict):
                merged[k] = {**base[k], **v}
        return merged
    return stored


def set_config(db: Session, key: str, value: dict, updated_by: str | None = None) -> dict:
    row = db.get(AppSetting, key)
    payload = json.dumps(value, ensure_ascii=False)
    if row is None:
        db.add(AppSetting(key=key, value=payload, updated_by=updated_by))
    else:
        row.value = payload
        row.updated_by = updated_by
    db.commit()
    return get_config(db, key)


def all_configs(db: Session) -> dict:
    return {key: get_config(db, key) for key in DEFAULT_CONFIG}
