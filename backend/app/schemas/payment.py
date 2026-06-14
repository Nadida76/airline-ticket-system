from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, field_validator

from app.schemas.common import ORMBaseModel


class PaymentStatus(str, Enum):
    pending = "pending"
    paid = "paid"
    failed = "failed"
    cancelled = "cancelled"
    refunded = "refunded"


class PaymentMethod(str, Enum):
    cash = "cash"
    card = "card"
    mobile_money = "mobile_money"
    bank_transfer = "bank_transfer"


class PaymentCreate(BaseModel):
    order_id: int
    payment_method: PaymentMethod | str
    amount: float
    currency_code: str = "XOF"
    transaction_id: Optional[str] = None
    payment_status: PaymentStatus | str = PaymentStatus.pending
    payment_date_at: Optional[datetime] = None
    provider_name: Optional[str] = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("amount must be greater than 0")
        return value

    @field_validator("currency_code")
    @classmethod
    def validate_currency_code(cls, value: str) -> str:
        normalized = (value or "XOF").strip().upper()
        if len(normalized) != 3:
            raise ValueError("currency_code must contain exactly 3 characters")
        return normalized

    @field_validator("payment_method")
    @classmethod
    def validate_payment_method(cls, value: PaymentMethod | str) -> str:
        normalized = value.value if hasattr(value, "value") else str(value).strip().lower()
        allowed = {"cash", "card", "mobile_money", "bank_transfer"}
        if normalized not in allowed:
            raise ValueError(f"payment_method must be one of: {', '.join(sorted(allowed))}")
        return normalized

    @field_validator("payment_status")
    @classmethod
    def validate_payment_status(cls, value: PaymentStatus | str) -> str:
        normalized = value.value if hasattr(value, "value") else str(value).strip().lower()
        allowed = {"pending", "paid", "failed", "cancelled", "refunded"}
        if normalized not in allowed:
            raise ValueError(f"payment_status must be one of: {', '.join(sorted(allowed))}")
        return normalized

    @field_validator("provider_name")
    @classmethod
    def validate_provider_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("transaction_id")
    @classmethod
    def validate_transaction_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class PaymentUpdate(BaseModel):
    payment_method: Optional[PaymentMethod | str] = None
    amount: Optional[float] = None
    currency_code: Optional[str] = None
    transaction_id: Optional[str] = None
    payment_status: Optional[PaymentStatus | str] = None
    payment_date_at: Optional[datetime] = None
    provider_name: Optional[str] = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: Optional[float]) -> Optional[float]:
        if value is None:
            return None
        if value <= 0:
            raise ValueError("amount must be greater than 0")
        return value

    @field_validator("currency_code")
    @classmethod
    def validate_currency_code(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip().upper()
        if len(normalized) != 3:
            raise ValueError("currency_code must contain exactly 3 characters")
        return normalized

    @field_validator("payment_method")
    @classmethod
    def validate_payment_method(cls, value: Optional[PaymentMethod | str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.value if hasattr(value, "value") else str(value).strip().lower()
        allowed = {"cash", "card", "mobile_money", "bank_transfer"}
        if normalized not in allowed:
            raise ValueError(f"payment_method must be one of: {', '.join(sorted(allowed))}")
        return normalized

    @field_validator("payment_status")
    @classmethod
    def validate_payment_status(cls, value: Optional[PaymentStatus | str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.value if hasattr(value, "value") else str(value).strip().lower()
        allowed = {"pending", "paid", "failed", "cancelled", "refunded"}
        if normalized not in allowed:
            raise ValueError(f"payment_status must be one of: {', '.join(sorted(allowed))}")
        return normalized

    @field_validator("provider_name")
    @classmethod
    def validate_provider_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @field_validator("transaction_id")
    @classmethod
    def validate_transaction_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None


class PaymentRead(ORMBaseModel):
    id: int
    order_id: int
    payment_method: str
    amount: float
    currency_code: str
    transaction_id: Optional[str] = None
    payment_status: str
    payment_date_at: Optional[datetime] = None
    provider_name: Optional[str] = None