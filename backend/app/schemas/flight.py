from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMBaseModel


class FlightStatus(str, Enum):
    scheduled = "scheduled"
    boarding = "boarding"
    departed = "departed"
    arrived = "arrived"
    cancelled = "cancelled"
    delayed = "delayed"


class FlightCreate(BaseModel):
    airline_id: int
    route_id: int
    aircraft_id: int
    departure_datetime: datetime
    arrival_datetime: Optional[datetime] = None
    total_seats: Optional[int] = None
    available_seats: Optional[int] = None
    flight_status: FlightStatus = FlightStatus.scheduled


class FlightUpdate(BaseModel):
    airline_id: Optional[int] = None
    route_id: Optional[int] = None
    aircraft_id: Optional[int] = None
    departure_datetime: Optional[datetime] = None
    arrival_datetime: Optional[datetime] = None
    total_seats: Optional[int] = None
    available_seats: Optional[int] = None
    flight_status: Optional[FlightStatus] = None


class FlightSearch(BaseModel):
    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None
    departure_date: Optional[date] = None
    passengers: int = 1


class FlightRead(ORMBaseModel):
    id: int
    airline_id: int
    route_id: int
    aircraft_id: Optional[int] = None
    flight_number: str
    departure_datetime: datetime
    arrival_datetime: datetime
    aircraft_type: Optional[str] = None
    total_seats: int
    available_seats: int
    flight_status: str
    airline_name: Optional[str] = None
    departure_airport_name: Optional[str] = None
    departure_city: Optional[str] = None
    arrival_airport_name: Optional[str] = None
    arrival_city: Optional[str] = None
    fare_id: Optional[int] = None
    price: Optional[float] = None
    class_name: Optional[str] = None
    currency_code: Optional[str] = None

    seat_map: list[str] = []
    occupied_seats: list[str] = []
    included_baggage_kg: int = 0

class FlightAdminRead(FlightRead):
    pass


class FlightDetail(FlightRead):
    pass