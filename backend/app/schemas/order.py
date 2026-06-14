from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, EmailStr

from app.schemas.common import ORMBaseModel


class OrderStatus(str, Enum):
    created = "created"
    reserved = "reserved"
    paid = "paid"
    ticketed = "ticketed"
    cancelled = "cancelled"
    refunded = "refunded"


class OrderPassengerCreate(BaseModel):
    first_name: str
    last_name: str
    middle_name: Optional[str] = None
    birth_date: date
    gender: Optional[str] = None
    citizenship: Optional[str] = None
    document_type: str = "passport"
    document_number: str
    document_expiry_date: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None


class OrderSeatSelection(BaseModel):
    passenger_id: Optional[int] = None
    passenger_index: Optional[int] = None
    passenger_name: Optional[str] = None
    seat: str
    price: float = 0.0


class SeatAssignmentRead(BaseModel):
    passenger_id: Optional[int] = None
    passenger_index: Optional[int] = None
    passenger_name: Optional[str] = None
    seat: str
    price: float = 0.0


class BaggageSelectionRead(BaseModel):
    passenger_id: Optional[int] = None
    passenger_index: Optional[int] = None
    passenger_name: Optional[str] = None
    included_kg: int = 0
    extra_kg: int = 0
    total_kg: int = 0
    price: float = 0.0


class TicketDocumentRead(BaseModel):
    agency_name: Optional[str] = None
    agency_contacts: Optional[str] = None
    agency_email: Optional[str] = None
    check_in_time: Optional[str] = None
    galileo_reference: Optional[str] = None
    consultant_name: Optional[str] = None

    departure_airport_code: Optional[str] = None
    arrival_airport_code: Optional[str] = None
    departure_airport_name: Optional[str] = None
    arrival_airport_name: Optional[str] = None

    operated_by: Optional[str] = None
    baggage_allowance_text: Optional[str] = None
    duration: Optional[str] = None
    aircraft_type: Optional[str] = None
    services_text: Optional[str] = None

    vendor_code: Optional[str] = None
    locator: Optional[str] = None
    services_line: Optional[str] = None
    status: Optional[str] = None
    stops: Optional[str] = None
    seat_number: Optional[str] = None
    departure_time: Optional[str] = None
    arrival_time: Optional[str] = None


class OrderCreate(BaseModel):
    flight_id: int
    fare_id: int
    passengers: list[OrderPassengerCreate]
    seats: list[OrderSeatSelection] = []
    services: dict[str, Any] = {}
    services_total: float = 0.0
    user_id: int | None = None
    booking_mode: str = "pay_now"
    ticket_document: dict[str, Any] = {}


class OrderUpdate(BaseModel):
    order_status: Optional[OrderStatus] = None
    payment_deadline: Optional[datetime] = None
    comment: Optional[str] = None


class OrderRead(ORMBaseModel):
    id: int
    user_id: int
    flight_id: int
    fare_id: int
    order_number: str
    order_date_created_at: datetime
    order_status: str
    total_amount: float
    currency_code: str
    payment_deadline: Optional[datetime] = None
    comment: Optional[str] = None


class OrderAdminRead(OrderRead):
    username: Optional[str] = None
    selected_seats: List[str] = []
    baggage_kg_total: int = 0
    services_total: float = 0.0
    booking_mode: str = "pay_now"


class OrderDetail(OrderRead):
    passengers: list["PassengerRead"] = []
    tickets: list["TicketRead"] = []
    payments: list["PaymentRead"] = []


from app.schemas.passenger import PassengerRead
from app.schemas.ticket import TicketRead
from app.schemas.payment import PaymentRead

OrderDetail.model_rebuild()


class TicketDetailRead(ORMBaseModel):
    id: int
    ticket_number: str
    booking_reference: Optional[str] = None
    seat_number: Optional[str] = None
    baggage_count: int
    ticket_status: str
    issued_at: datetime

    passenger_id: int
    passenger_name: Optional[str] = None
    passenger_document_number: Optional[str] = None

    flight_id: int
    flight_number: Optional[str] = None
    departure_datetime: Optional[datetime] = None
    arrival_datetime: Optional[datetime] = None

    airline_name: Optional[str] = None
    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None
    class_name: Optional[str] = None
    currency_code: Optional[str] = None

    departure_airport_code: Optional[str] = None
    arrival_airport_code: Optional[str] = None
    departure_airport_name: Optional[str] = None
    arrival_airport_name: Optional[str] = None

    operated_by: Optional[str] = None
    aircraft_type: Optional[str] = None
    duration: Optional[str] = None
    baggage_allowance_text: Optional[str] = None
    services_text: Optional[str] = None
    vendor_code: Optional[str] = None
    locator: Optional[str] = None
    check_in_time: Optional[str] = None
    galileo_reference: Optional[str] = None
    consultant_name: Optional[str] = None
    services_line: Optional[str] = None
    status_text: Optional[str] = None
    stops: Optional[str] = None


class PaymentShortRead(ORMBaseModel):
    id: int
    payment_method: str
    amount: float
    currency_code: str
    transaction_id: Optional[str] = None
    payment_status: str
    payment_date_at: Optional[datetime] = None
    provider_name: Optional[str] = None


class OrderDetailRead(ORMBaseModel):
    id: int
    user_id: int
    flight_id: int
    fare_id: int
    order_number: str
    order_date_created_at: datetime
    order_status: str
    total_amount: float
    currency_code: str
    payment_deadline: Optional[datetime] = None
    comment: Optional[str] = None

    flight_number: Optional[str] = None
    departure_datetime: Optional[datetime] = None
    arrival_datetime: Optional[datetime] = None
    airline_name: Optional[str] = None
    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None
    class_name: Optional[str] = None

    selected_seats: List[str] = []
    seat_assignments: List[SeatAssignmentRead] = []
    baggage_kg_total: int = 0
    baggage_items: List[BaggageSelectionRead] = []
    services: Dict[str, Any] = {}
    services_total: float = 0.0
    booking_mode: str = "pay_now"
    ticket_document: Optional[TicketDocumentRead] = None

    passengers: List[PassengerRead] = []
    tickets: List[TicketDetailRead] = []
    payments: List[PaymentShortRead] = []