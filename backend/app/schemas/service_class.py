from typing import Optional
from pydantic import BaseModel
from app.schemas.common import ORMBaseModel


class ServiceClassCreate(BaseModel):
    class_name: str
    class_code: str
    baggage_allowance_kg: int = 0
    cabin_baggage_kg: int = 0
    refundable: bool = False
    exchangeable: bool = False
    description: Optional[str] = None


class ServiceClassUpdate(BaseModel):
    class_name: Optional[str] = None
    class_code: Optional[str] = None
    baggage_allowance_kg: Optional[int] = None
    cabin_baggage_kg: Optional[int] = None
    refundable: Optional[bool] = None
    exchangeable: Optional[bool] = None
    description: Optional[str] = None


class ServiceClassRead(ORMBaseModel):
    id: int
    class_name: str
    class_code: str
    baggage_allowance_kg: int
    cabin_baggage_kg: int
    refundable: bool
    exchangeable: bool
    description: Optional[str] = None


class ServiceClassAdminRead(ServiceClassRead):
    pass