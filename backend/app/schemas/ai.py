from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ClassifyRequest(BaseModel):
    report_id: str
    force: bool = False


class SimilarityRequest(BaseModel):
    report_id: str
    persist: bool = True


class AnalystAskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    language: Literal["ar", "en"] = "en"


class SettingsUpdateRequest(BaseModel):
    value: dict
