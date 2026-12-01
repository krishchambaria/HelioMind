import unicodedata
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

# Mirrors the frontend rule (at least 2 characters after trimming); the upper bound is a backend safety limit.
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]


class ProfileResponse(BaseModel):
    id: str
    full_name: str | None = None
    email: str | None = None  # read-only here: email changes go through Supabase Auth
    created_at: datetime | None = None


class ProfileUpdateRequest(BaseModel):
    """Partial update. Omitted fields are left untouched; unknown fields (id, user_id, email...) are rejected."""

    model_config = ConfigDict(extra="forbid")

    full_name: FullName | None = None

    @field_validator("full_name", mode="before")
    @classmethod
    def _reject_null(cls, value):
        if value is None:
            raise ValueError("full_name cannot be cleared")
        return value

    @field_validator("full_name", mode="after")
    @classmethod
    def _reject_control_characters(cls, value):
        # Cc only: legitimate names may contain format characters (e.g. ZWJ/ZWNJ in Indic scripts).
        if value is not None and any(unicodedata.category(ch) == "Cc" for ch in value):
            raise ValueError("full_name contains invalid characters")
        return value
