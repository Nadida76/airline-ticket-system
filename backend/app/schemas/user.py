from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.validators import validate_password, validate_phone, validate_username
from app.schemas.common import ORMBaseModel


class UserRole(str, Enum):
    passenger = "passenger"
    operator = "operator"
    admin = "admin"
    service = "service"


class UserStatus(str, Enum):
    active = "active"
    blocked = "blocked"
    inactive = "inactive"


class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=8, max_length=128)
    email: EmailStr
    phone: Optional[str] = None
    role: UserRole = UserRole.passenger
    account_status: UserStatus = UserStatus.active

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        return validate_username(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return validate_password(value)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: Optional[str]) -> Optional[str]:
        return validate_phone(value)


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    role: Optional[UserRole] = None
    account_status: Optional[UserStatus] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: Optional[str]) -> Optional[str]:
        return validate_phone(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return validate_password(value)


class UserRead(ORMBaseModel):
    id: int
    username: str
    email: EmailStr
    phone: Optional[str] = None
    role: str
    registration_date: datetime
    account_status: str


class UserAdminRead(UserRead):
    pass
