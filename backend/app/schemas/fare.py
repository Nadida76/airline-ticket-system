from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, field_validator

from app.schemas.common import ORMBaseModel


class FareCreate(BaseModel):
    flight_id: int
    class_id: int
    price: float
    currency_code: str = "XOF"
    included_baggage_kg: int = 0
    baggage_included: Optional[bool] = None
    exchange_allowed: bool = False
    refund_allowed: bool = False
    fare_rules: Optional[str] = None

    @field_validator("currency_code")
    @classmethod
    def validate_currency_code(cls, value: str) -> str:
        normalized = (value or "XOF").strip().upper()
        if len(normalized) != 3:
            raise ValueError("currency_code must contain exactly 3 characters")
        return normalized

    @field_validator("included_baggage_kg")
    @classmethod
    def validate_included_baggage_kg(cls, value: int) -> int:
        if value < 0:
          raise ValueError("included_baggage_kg cannot be negative")
        return value

    @field_validator("fare_rules")
    @classmethod
    def validate_fare_rules(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class FareUpdate(BaseModel):
    flight_id: Optional[int] = None
    class_id: Optional[int] = None
    price: Optional[float] = None
    currency_code: Optional[str] = None
    included_baggage_kg: Optional[int] = None
    baggage_included: Optional[bool] = None
    exchange_allowed: Optional[bool] = None
    refund_allowed: Optional[bool] = None
    fare_rules: Optional[str] = None

    @field_validator("currency_code")
    @classmethod
    def validate_currency_code(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip().upper()
        if len(normalized) != 3:
            raise ValueError("currency_code must contain exactly 3 characters")
        return normalized

    @field_validator("included_baggage_kg")
    @classmethod
    def validate_included_baggage_kg(cls, value: Optional[int]) -> Optional[int]:
        if value is None:
            return None
        if value < 0:
            raise ValueError("included_baggage_kg cannot be negative")
        return value

    @field_validator("fare_rules")
    @classmethod
    def validate_fare_rules(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class FareRead(ORMBaseModel):
    id: int
    flight_id: int
    class_id: int
    fare_code: str
    price: float
    currency_code: str
    included_baggage_kg: int
    baggage_included: bool
    exchange_allowed: bool
    refund_allowed: bool
    fare_rules: Optional[str] = None


class FareDetail(FareRead):
    class_name: Optional[str] = None
    class_code: Optional[str] = None
    flight_number: Optional[str] = None