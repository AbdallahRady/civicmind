from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

PHONE_RE = re.compile(r"^\+?[0-9\s\-]{7,20}$")


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    preferred_language: Literal["ar", "en"] = "ar"
    phone: str | None = Field(default=None, max_length=32)
    district: str | None = Field(default=None, max_length=120)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if value.isdigit() or value.isalpha():
            raise ValueError("Password must mix letters and numbers")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone(cls, value: str | None) -> str | None:
        if value and not PHONE_RE.match(value):
            raise ValueError("Invalid phone number")
        return value


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: str
    user: dict


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    preferred_language: Literal["ar", "en"] | None = None
    phone: str | None = Field(default=None, max_length=32)
    district: str | None = Field(default=None, max_length=120)
    notifications_email: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
