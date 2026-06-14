from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMBaseModel


class AircraftCreate(BaseModel):
    aircraft_code: str = Field(..., min_length=2, max_length=20)
    aircraft_name: str = Field(..., min_length=2, max_length=100)
    model_name: Optional[str] = Field(default=None, max_length=100)
    seats_count: int
    is_active: bool = True

    @field_validator("aircraft_code", "aircraft_name", "model_name")
    @classmethod
    def strip_text(cls, value):
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class AircraftUpdate(BaseModel):
    aircraft_code: Optional[str] = Field(default=None, min_length=2, max_length=20)
    aircraft_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    model_name: Optional[str] = Field(default=None, max_length=100)
    seats_count: Optional[int] = None
    is_active: Optional[bool] = None

    @field_validator("aircraft_code", "aircraft_name", "model_name")
    @classmethod
    def strip_text(cls, value):
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class AircraftRead(ORMBaseModel):
    id: int
    aircraft_code: str
    aircraft_name: str
    model_name: Optional[str] = None
    seats_count: int
    is_active: bool