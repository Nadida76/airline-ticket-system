from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.common import ORMBaseModel


class TicketStatus(str, Enum):
    issued = "issued"
    void = "void"
    refunded = "refunded"
    used = "used"


class TicketBase(BaseModel):
    order_id: int
    passenger_id: int
    flight_id: int
    fare_id: int
    ticket_number: str
    booking_reference: Optional[str] = None
    seat_number: Optional[str] = None
    baggage_count: int = 0
    ticket_status: TicketStatus = TicketStatus.issued


class TicketCreate(TicketBase):
    pass


class TicketUpdate(BaseModel):
    booking_reference: Optional[str] = Field(default=None, max_length=40)
    baggage_count: Optional[int] = Field(default=None, ge=0)

    # Эти поля оставлены только для совместимости схемы,
    # но в router они не должны обновляться через обычный PUT.
    seat_number: Optional[str] = Field(default=None, max_length=10)
    ticket_status: Optional[TicketStatus] = None

    # Эти поля блокируются полностью
    order_id: Optional[int] = None
    passenger_id: Optional[int] = None
    flight_id: Optional[int] = None
    fare_id: Optional[int] = None
    ticket_number: Optional[str] = None


class TicketAssignSeatRequest(BaseModel):
    seat_number: str = Field(..., min_length=1, max_length=10)
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketVoidRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketRefundRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketMarkUsedRequest(BaseModel):
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketRead(ORMBaseModel):
    id: int
    order_id: int
    passenger_id: int
    flight_id: int
    fare_id: int
    ticket_number: str
    booking_reference: Optional[str] = None
    seat_number: Optional[str] = None
    baggage_count: int
    ticket_status: str
    issued_at: datetime


class TicketAdminRead(TicketRead):
    order_number: Optional[str] = None
    passenger_name: Optional[str] = None
    flight_number: Optional[str] = None

    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None

    departure_airport_code: Optional[str] = None
    arrival_airport_code: Optional[str] = None

    departure_airport_name: Optional[str] = None
    arrival_airport_name: Optional[str] = None

    airline_name: Optional[str] = None
    class_name: Optional[str] = None

    departure_datetime: Optional[datetime] = None
    arrival_datetime: Optional[datetime] = None
    aircraft_type: Optional[str] = None
    duration: Optional[str] = None


class TicketListResponse(BaseModel):
    items: list[TicketAdminRead]
    total: int
    page: int
    page_size: int
    pages: int
    sort_by: str
    sort_dir: str


class TicketDetail(TicketRead):
    pass


class TicketBulkIdsRequest(BaseModel):
    ticket_ids: list[int] = Field(..., min_length=1)
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketBulkVoidRequest(BaseModel):
    ticket_ids: list[int] = Field(..., min_length=1)
    reason: str = Field(..., min_length=3, max_length=500)
    comment: Optional[str] = Field(default=None, max_length=500)


class TicketBulkActionItemResult(BaseModel):
    ticket_id: int
    ticket_number: Optional[str] = None
    success: bool
    message: str
    status_before: Optional[str] = None
    status_after: Optional[str] = None


class TicketBulkActionResponse(BaseModel):
    total_requested: int
    success_count: int
    failed_count: int
    results: list[TicketBulkActionItemResult]


class TicketExportRequest(BaseModel):
    ticket_ids: list[int] = Field(..., min_length=1)