from typing import Optional
from pydantic import BaseModel
from app.schemas.common import ORMBaseModel


class AirlineCreate(BaseModel):
    airline_name: str
    iata_code: Optional[str] = None
    icao_code: Optional[str] = None
    country: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None


class AirlineUpdate(BaseModel):
    airline_name: Optional[str] = None
    iata_code: Optional[str] = None
    icao_code: Optional[str] = None
    country: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    status: Optional[str] = None


class AirlineRead(ORMBaseModel):
    id: int
    airline_name: str
    iata_code: Optional[str] = None
    icao_code: Optional[str] = None
    country: Optional[str] = None
    contact_phone: Optional[str] = None
    contact_email: Optional[str] = None
    status: str


class AirlineAdminRead(AirlineRead):
    pass