from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class ReportCreateRequest(BaseModel):
    title: str = Field(min_length=4, max_length=180)
    description: str = Field(min_length=10, max_length=4000)
    category_id: str | None = None
    category_slug: str | None = None
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    city_id: str | None = None
    district: str | None = Field(default=None, max_length=120)
    address_text: str | None = Field(default=None, max_length=240)
    severity: int = Field(default=3, ge=1, le=5)
    affected_area_m2: float = Field(default=40, ge=1, le=20000)
    language: Literal["ar", "en"] = "ar"

    @field_validator("title", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class ReportUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=4, max_length=180)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    category_id: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    severity: int | None = Field(default=None, ge=1, le=5)
    affected_area_m2: float | None = Field(default=None, ge=1, le=20000)
    address_text: str | None = Field(default=None, max_length=240)


class ReportStatusUpdate(BaseModel):
    status: Literal["submitted", "under_review", "verified", "in_progress", "resolved", "rejected", "duplicate"]
    notes: str | None = Field(default=None, max_length=2000)


class ReviewDecisionRequest(BaseModel):
    action: Literal["verify", "reject", "request_info", "set_status", "adjust_category", "confirm_duplicate",
                   "reject_duplicate", "adjust_priority"]
    notes: str | None = Field(default=None, max_length=2000)
    category_id: str | None = None
    duplicate_of_report_id: str | None = None
    similarity_id: str | None = None
    severity: int | None = Field(default=None, ge=1, le=5)
    affected_area_m2: float | None = Field(default=None, ge=1, le=20000)
    priority_weights: dict[str, float] | None = None


class ReportListParams(BaseModel):
    page: int = 1
    page_size: int = 20
    status: list[str] | None = None
    category: str | None = None
    district: str | None = None
    search: str | None = None
    mine: bool = False
    days: int | None = None
    bbox: str | None = None
    sort: str = "recent"
    city_id: str | None = None
    min_priority: float | None = None
    review_required: bool | None = None
