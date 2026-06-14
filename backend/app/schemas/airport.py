from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMBaseModel


def _normalize_upper(value: str | None, max_len: int) -> str | None:
    if value is None:
        return None
    cleaned = "".join(ch for ch in str(value).upper().strip() if "A" <= ch <= "Z")
    return cleaned[:max_len] if cleaned else None


class AirportBase(BaseModel):
    airport_name: str = Field(..., min_length=1, max_length=200)
    city: str = Field(..., min_length=1, max_length=120)
    country: str = Field(..., min_length=1, max_length=120)

    iata_code: str = Field(..., min_length=3, max_length=3)
    icao_code: Optional[str] = Field(default=None, min_length=4, max_length=4)

    timezone_name: Optional[str] = Field(default=None, max_length=80)

    latitude: Optional[float] = None
    longitude: Optional[float] = None

    status: str = "active"

    @field_validator("iata_code", mode="before")
    @classmethod
    def validate_iata(cls, value):
        normalized = _normalize_upper(value, 3)
        if not normalized or len(normalized) != 3:
            raise ValueError("IATA must contain exactly 3 Latin letters")
        return normalized

    @field_validator("icao_code", mode="before")
    @classmethod
    def validate_icao(cls, value):
        normalized = _normalize_upper(value, 4)
        if normalized is not None and len(normalized) != 4:
            raise ValueError("ICAO must contain exactly 4 Latin letters")
        return normalized

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, value):
        if value is not None and not (-90 <= value <= 90):
            raise ValueError("Latitude must be between -90 and 90")
        return value

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, value):
        if value is not None and not (-180 <= value <= 180):
            raise ValueError("Longitude must be between -180 and 180")
        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        normalized = str(value or "active").lower().strip()
        if normalized not in {"active", "inactive"}:
            raise ValueError("Status must be active or inactive")
        return normalized


class AirportCreate(AirportBase):
    pass


class AirportUpdate(BaseModel):
    airport_name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    city: Optional[str] = Field(default=None, min_length=1, max_length=120)
    country: Optional[str] = Field(default=None, min_length=1, max_length=120)

    iata_code: Optional[str] = Field(default=None, min_length=3, max_length=3)
    icao_code: Optional[str] = Field(default=None, min_length=4, max_length=4)

    timezone_name: Optional[str] = Field(default=None, max_length=80)

    latitude: Optional[float] = None
    longitude: Optional[float] = None

    status: Optional[str] = None

    @field_validator("iata_code", mode="before")
    @classmethod
    def validate_iata(cls, value):
        if value is None:
            return value
        normalized = _normalize_upper(value, 3)
        if not normalized or len(normalized) != 3:
            raise ValueError("IATA must contain exactly 3 Latin letters")
        return normalized

    @field_validator("icao_code", mode="before")
    @classmethod
    def validate_icao(cls, value):
        if value is None or value == "":
            return None
        normalized = _normalize_upper(value, 4)
        if not normalized or len(normalized) != 4:
            raise ValueError("ICAO must contain exactly 4 Latin letters")
        return normalized

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, value):
        if value is not None and not (-90 <= value <= 90):
            raise ValueError("Latitude must be between -90 and 90")
        return value

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, value):
        if value is not None and not (-180 <= value <= 180):
            raise ValueError("Longitude must be between -180 and 180")
        return value

    @field_validator("status")
    @classmethod
    def validate_status(cls, value):
        if value is None:
            return value
        normalized = str(value).lower().strip()
        if normalized not in {"active", "inactive"}:
            raise ValueError("Status must be active or inactive")
        return normalized


class AirportRead(ORMBaseModel):
    id: int
    airport_name: str
    city: str
    country: str
    iata_code: str
    icao_code: Optional[str] = None
    timezone_name: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str

class AirportAdminRead(AirportBase):
    pass