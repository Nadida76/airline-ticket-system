from __future__ import annotations

from datetime import datetime
from pydantic import BaseModel, Field


class OperatorPassengerFlightRead(BaseModel):
    flight_id: int
    ticket_id: int
    ticket_number: str
    flight_number: str | None = None
    departure_city: str | None = None
    arrival_city: str | None = None
    departure_datetime: datetime | None = None
    arrival_datetime: datetime | None = None
    seat_number: str | None = None
    ticket_status: str


class OperatorCheckInRequest(BaseModel):
    passenger_id: int = Field(..., gt=0)
    flight_id: int = Field(..., gt=0)
    seat_number: str = Field(..., min_length=1, max_length=10)


class OperatorCheckInResponse(BaseModel):
    message: str
    ticket_id: int
    ticket_number: str
    passenger_id: int
    flight_id: int
    seat_number: str
    ticket_status: str