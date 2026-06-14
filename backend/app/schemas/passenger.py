from datetime import date
from enum import Enum
from typing import Optional
from pydantic import BaseModel, EmailStr
from app.schemas.common import ORMBaseModel


class Gender(str, Enum):
    male = "male"
    female = "female"
    other = "other"


class PassengerCreate(BaseModel):
    first_name: str
    last_name: str
    middle_name: Optional[str] = None
    birth_date: date
    gender: Optional[Gender] = None
    citizenship: Optional[str] = None
    document_type: str = "passport"
    document_number: str
    document_expiry_date: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None


class PassengerUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    middle_name: Optional[str] = None
    birth_date: Optional[date] = None
    gender: Optional[Gender] = None
    citizenship: Optional[str] = None
    document_type: Optional[str] = None
    document_number: Optional[str] = None
    document_expiry_date: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None


class PassengerRead(ORMBaseModel):
    id: int
    first_name: str
    last_name: str
    middle_name: Optional[str] = None
    birth_date: date
    gender: Optional[str] = None
    citizenship: Optional[str] = None
    document_type: str
    document_number: str
    document_expiry_date: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
