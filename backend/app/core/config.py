"""Runtime configuration.

Every value can be overridden by an environment variable so the same image runs
locally (SQLite / inline worker) and in the cloud (PostgreSQL + PostGIS / Redis + RQ).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _env(name: str, default: str) -> str:
    value = os.environ.get(name)
    return default if value is None or value == "" else value


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name, str(default)))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(_env(name, str(default)))
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    return _env(name, "true" if default else "false").strip().lower() in {"1", "true", "yes", "on"}


BASE_DIR = Path(__file__).resolve().parents[2]  # backend/
REPO_DIR = BASE_DIR.parent


@dataclass
class Settings:
    app_name: str = "CivicMind"
    api_prefix: str = "/api/v1"
    environment: str = field(default_factory=lambda: _env("ENVIRONMENT", "development"))

    # --- persistence -----------------------------------------------------
    # PostgreSQL + PostGIS in docker-compose. SQLite keeps the demo runnable on a
    # machine without Docker (spatial columns degrade to WKT text, see db/types.py).
    database_url: str = field(
        default_factory=lambda: _env("DATABASE_URL", f"sqlite:///{REPO_DIR / 'data' / 'civicmind.db'}")
    )
    db_echo: bool = field(default_factory=lambda: _env_bool("DB_ECHO", False))

    # --- queue -----------------------------------------------------------
    redis_url: str = field(default_factory=lambda: _env("REDIS_URL", ""))
    ai_queue_name: str = field(default_factory=lambda: _env("AI_QUEUE_NAME", "civicmind-ai"))
    ai_job_max_attempts: int = field(default_factory=lambda: _env_int("AI_JOB_MAX_ATTEMPTS", 3))

    # --- auth ------------------------------------------------------------
    secret_key: str = field(default_factory=lambda: _env("SECRET_KEY", "civicmind-dev-secret-change-me"))
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = field(default_factory=lambda: _env_int("ACCESS_TOKEN_MINUTES", 720))

    # --- uploads ---------------------------------------------------------
    storage_dir: Path = field(default_factory=lambda: Path(_env("STORAGE_DIR", str(REPO_DIR / "data" / "uploads"))))
    media_url: str = field(default_factory=lambda: _env("MEDIA_URL", "/media"))
    max_upload_mb: int = field(default_factory=lambda: _env_int("MAX_UPLOAD_MB", 8))
    max_image_side: int = field(default_factory=lambda: _env_int("MAX_IMAGE_SIDE", 1600))

    # --- AI --------------------------------------------------------------
    ai_enabled: bool = field(default_factory=lambda: _env_bool("AI_ENABLED", True))
    ai_image_model: str = field(default_factory=lambda: _env("AI_IMAGE_MODEL", "MobileCLIP2-S0"))
    ai_image_pretrained: str = field(default_factory=lambda: _env("AI_IMAGE_PRETRAINED", "dfndr2b"))
    ai_text_model: str = field(
        default_factory=lambda: _env("AI_TEXT_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
    )
    ai_device: str = field(default_factory=lambda: _env("AI_DEVICE", "cpu"))
    ai_model_dir: str = field(default_factory=lambda: _env("AI_MODEL_DIR", ""))  # offline cache, optional
    classification_threshold: float = field(default_factory=lambda: _env_float("CLASSIFICATION_THRESHOLD", 0.45))

    # Analyst LLM is optional. Without it the analyst answers from SQL facts only.
    analyst_llm_base_url: str = field(default_factory=lambda: _env("ANALYST_LLM_BASE_URL", ""))
    analyst_llm_api_key: str = field(default_factory=lambda: _env("ANALYST_LLM_API_KEY", ""))
    analyst_llm_model: str = field(default_factory=lambda: _env("ANALYST_LLM_MODEL", ""))

    # --- privacy / limits ------------------------------------------------
    public_location_fuzz_m: int = field(default_factory=lambda: _env_int("PUBLIC_LOCATION_FUZZ_M", 120))
    rate_limit_per_minute: int = field(default_factory=lambda: _env_int("RATE_LIMIT_PER_MINUTE", 240))
    auth_rate_limit_per_minute: int = field(default_factory=lambda: _env_int("AUTH_RATE_LIMIT_PER_MINUTE", 20))

    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip() for o in _env("CORS_ORIGINS", "http://localhost:5173,http://localhost:8080,http://127.0.0.1:5173").split(",")
            if o.strip()
        ]
    )

    def ensure_dirs(self) -> None:
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        if self.database_url.startswith("sqlite"):
            path = self.database_url.split("sqlite:///")[-1]
            if path and path != ":memory:":
                Path(path).parent.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_dirs()
