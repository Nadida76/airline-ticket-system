from __future__ import annotations

import json
import re
from datetime import datetime, timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import ensure_owner_or_staff, get_current_user, is_staff, require_roles
from app.deps import get_db
from app.models.fare import Fare
from app.models.flight import Flight
from app.models.order import Order
from app.models.passenger import Passenger
from app.models.route import Route
from app.models.ticket import Ticket
from app.models.user import User
from app.schemas.order import (
    BaggageSelectionRead,
    OrderAdminRead,
    OrderCreate,
    OrderDetailRead,
    OrderRead,
    OrderUpdate,
    PaymentShortRead,
    SeatAssignmentRead,
    TicketDetailRead,
    TicketDocumentRead,
)

router = APIRouter(prefix="/orders", tags=["orders"])

SEAT_RE = re.compile(r"^[1-9]\d{0,2}[A-F]$")


def _base_order_query(db: Session):
    return db.query(Order).options(
        joinedload(Order.user),
        joinedload(Order.flight).joinedload(Flight.airline),
        joinedload(Order.flight).joinedload(Flight.route).joinedload(Route.departure_airport),
        joinedload(Order.flight).joinedload(Flight.route).joinedload(Route.arrival_airport),
        joinedload(Order.fare).joinedload(Fare.service_class),
        joinedload(Order.passengers),
        joinedload(Order.payments),
        joinedload(Order.tickets).joinedload(Ticket.passenger),
        joinedload(Order.tickets).joinedload(Ticket.flight).joinedload(Flight.airline),
        joinedload(Order.tickets).joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.departure_airport),
        joinedload(Order.tickets).joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.arrival_airport),
        joinedload(Order.tickets).joinedload(Ticket.fare).joinedload(Fare.service_class),
    )


def _parse_order_meta(order: Order) -> dict:
    if not order.comment:
        return {}
    try:
        parsed = json.loads(order.comment)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _normalize_booking_mode(value: str | None) -> str:
    return "reserve" if str(value or "").strip().lower() == "reserve" else "pay_now"


def _passenger_full_name(passenger_payload) -> str:
    return " ".join(
        part
        for part in [
            getattr(passenger_payload, "last_name", None),
            getattr(passenger_payload, "first_name", None),
            getattr(passenger_payload, "middle_name", None),
        ]
        if part
    )

def create_order_with_checkin_time(order):

    ticket_document = {
        "agency_name": "AIRLINE Guiné-Bissau",
        "agency_contacts": "+7 991 296 32 65",
        "agency_email": "supportgw@airlinebissau.com",
        "galileo_reference": "SSLopes",
        "consultant_name": "Senikson Sandro Lopes",
    }
    
    order.comment = json.dumps({"ticket_document": ticket_document})

def _sum_nested_prices(value) -> float:
    total = 0.0

    if isinstance(value, dict):
        if "price" in value:
            try:
                total += float(value.get("price") or 0)
            except Exception:
                pass
        for nested in value.values():
            if isinstance(nested, (dict, list)):
                total += _sum_nested_prices(nested)

    elif isinstance(value, list):
        for item in value:
            total += _sum_nested_prices(item)

    return total


def _get_taken_seats_for_flight(db: Session, flight_id: int) -> set[str]:
    taken = set()

    active_orders = (
        db.query(Order)
        .filter(
            Order.flight_id == flight_id,
            Order.order_status.in_(["reserved", "paid", "ticketed"]),
        )
        .all()
    )

    for order in active_orders:
        meta = _parse_order_meta(order)
        for seat in meta.get("selected_seats", []):
            if seat:
                taken.add(str(seat).upper())

    issued_tickets = (
        db.query(Ticket)
        .filter(Ticket.flight_id == flight_id, Ticket.seat_number.isnot(None))
        .all()
    )

    for ticket in issued_tickets:
        if ticket.seat_number:
            taken.add(str(ticket.seat_number).upper())

    return taken


def _normalize_seat_assignments(payload: OrderCreate) -> list[dict]:
    passengers_count = len(payload.passengers or [])
    if not payload.seats:
        return []

    normalized = []
    used_seats = set()

    for index, item in enumerate(payload.seats):
        seat_value = str(item.seat or "").strip().upper()

        if not SEAT_RE.fullmatch(seat_value):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Некорректный формат места: {seat_value}",
            )

        if seat_value in used_seats:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Место {seat_value} выбрано более одного раза",
            )

        used_seats.add(seat_value)

        passenger_index = item.passenger_index if item.passenger_index is not None else index
        if passenger_index < 0 or passenger_index >= passengers_count:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Некорректная привязка места к пассажиру",
            )

        passenger_name = _passenger_full_name(payload.passengers[passenger_index])

        normalized.append(
            {
                "passenger_id": item.passenger_id,
                "passenger_index": passenger_index,
                "passenger_name": passenger_name,
                "seat": seat_value,
                "price": float(item.price or 0),
            }
        )

    if len(normalized) != passengers_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Для каждого пассажира должно быть выбрано место",
        )

    return normalized


def _normalize_baggage_items(payload: OrderCreate, fare: Fare) -> tuple[list[dict], int]:
    services = payload.services or {}
    baggage_raw = services.get("baggage", []) if isinstance(services, dict) else []

    if not isinstance(baggage_raw, list):
        return [], 0

    included_kg = int(getattr(fare, "included_baggage_kg", 0) or 0)
    passengers_count = len(payload.passengers or [])
    normalized = []
    total_kg = 0

    for index, item in enumerate(baggage_raw):
        if not isinstance(item, dict):
            continue

        passenger_index = item.get("passenger_index", index)
        if passenger_index is None or passenger_index < 0 or passenger_index >= passengers_count:
            continue

        extra_kg = int(item.get("extra_kg") or 0)
        if extra_kg < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Дополнительный багаж не может быть отрицательным",
            )

        passenger_name = _passenger_full_name(payload.passengers[passenger_index])
        price = float(item.get("price") or 0)
        total_for_passenger = included_kg + extra_kg

        normalized.append(
            {
                "passenger_id": item.get("passenger_id"),
                "passenger_index": passenger_index,
                "passenger_name": passenger_name,
                "included_kg": included_kg,
                "extra_kg": extra_kg,
                "total_kg": total_for_passenger,
                "price": price,
            }
        )
        total_kg += total_for_passenger

    return normalized, total_kg


def _normalize_ticket_document(payload: OrderCreate, flight: Flight, fare: Fare) -> dict:
    source = payload.ticket_document or {}
    if not isinstance(source, dict):
        source = {}

    route = flight.route if flight else None
    departure_airport = route.departure_airport if route and route.departure_airport else None
    arrival_airport = route.arrival_airport if route and route.arrival_airport else None
    airline_name = flight.airline.airline_name if flight and flight.airline else None
    class_name = fare.service_class.class_name if fare and fare.service_class else None

    return {
        "agency_name": source.get("agency_name"),
        "agency_contacts": source.get("agency_contacts"),
        "agency_email": source.get("agency_email"),
        "check_in_time": source.get("check_in_time"),
        "galileo_reference": source.get("galileo_reference"),
        "consultant_name": source.get("consultant_name"),
        "departure_airport_code": source.get("departure_airport_code") or getattr(departure_airport, "iata_code", None),
        "arrival_airport_code": source.get("arrival_airport_code") or getattr(arrival_airport, "iata_code", None),
        "departure_airport_name": source.get("departure_airport_name") or getattr(departure_airport, "airport_name", None),
        "arrival_airport_name": source.get("arrival_airport_name") or getattr(arrival_airport, "airport_name", None),
        "operated_by": source.get("operated_by") or airline_name,
        "baggage_allowance_text": source.get("baggage_allowance_text"),
        "duration": source.get("duration"),
        "aircraft_type": source.get("aircraft_type") or getattr(flight, "aircraft_type", None),
        "services_text": source.get("services_text"),
        "vendor_code": source.get("vendor_code"),
        "locator": source.get("locator"),
        "services_line": source.get("services_line"),
        "status": source.get("status") or "Confirmed",
        "stops": source.get("stops") or "Non-stop",
        "seat_number": source.get("seat_number"),
        "departure_time": source.get("departure_time"),
        "arrival_time": source.get("arrival_time"),
        "airline_name": airline_name,
        "class_name": class_name,
    }


def _serialize_order(order: Order) -> OrderAdminRead:
    meta = _parse_order_meta(order)

    return OrderAdminRead(
        id=order.id,
        user_id=order.user_id,
        flight_id=order.flight_id,
        fare_id=order.fare_id,
        order_number=order.order_number,
        order_date_created_at=order.order_date_created_at,
        order_status=order.order_status,
        total_amount=float(order.total_amount),
        currency_code=order.currency_code,
        payment_deadline=order.payment_deadline,
        comment=order.comment,
        username=order.user.username if order.user else None,
        selected_seats=meta.get("selected_seats", []),
        baggage_kg_total=int(meta.get("baggage_kg_total", 0) or 0),
        services_total=float(meta.get("services_total", 0) or 0),
        booking_mode=meta.get("booking_mode", "pay_now"),
    )


def _serialize_order_detail(order: Order) -> OrderDetailRead:
    flight = order.flight
    route = flight.route if flight else None
    departure_airport = route.departure_airport if route else None
    arrival_airport = route.arrival_airport if route else None
    fare = order.fare
    service_class = fare.service_class if fare else None
    meta = _parse_order_meta(order)

    raw_ticket_document = meta.get("ticket_document", {})
    ticket_document = raw_ticket_document if isinstance(raw_ticket_document, dict) else {}

    tickets = []
    for ticket in order.tickets:
        ticket_flight = ticket.flight
        ticket_route = ticket_flight.route if ticket_flight else None
        ticket_departure_airport = ticket_route.departure_airport if ticket_route else None
        ticket_arrival_airport = ticket_route.arrival_airport if ticket_route else None
        ticket_fare = ticket.fare
        ticket_service_class = ticket_fare.service_class if ticket_fare else None

        passenger_name = None
        if ticket.passenger:
            passenger_name = " ".join(
                part
                for part in [
                    ticket.passenger.last_name,
                    ticket.passenger.first_name,
                    ticket.passenger.middle_name,
                ]
                if part
            )

        tickets.append(
            TicketDetailRead(
                id=ticket.id,
                ticket_number=ticket.ticket_number,
                booking_reference=ticket.booking_reference,
                seat_number=ticket.seat_number,
                baggage_count=ticket.baggage_count,
                ticket_status=ticket.ticket_status,
                issued_at=ticket.issued_at,
                passenger_id=ticket.passenger_id,
                passenger_name=passenger_name,
                passenger_document_number=ticket.passenger.document_number if ticket.passenger else None,
                flight_id=ticket.flight_id,
                flight_number=ticket_flight.flight_number if ticket_flight else None,
                departure_datetime=ticket_flight.departure_datetime if ticket_flight else None,
                arrival_datetime=ticket_flight.arrival_datetime if ticket_flight else None,
                airline_name=ticket_flight.airline.airline_name if ticket_flight and ticket_flight.airline else None,
                departure_city=ticket_departure_airport.city if ticket_departure_airport else None,
                arrival_city=ticket_arrival_airport.city if ticket_arrival_airport else None,
                class_name=ticket_service_class.class_name if ticket_service_class else None,
                currency_code=ticket_fare.currency_code if ticket_fare else None,
                departure_airport_code=ticket_document.get("departure_airport_code") or getattr(ticket_departure_airport, "iata_code", None),
                arrival_airport_code=ticket_document.get("arrival_airport_code") or getattr(ticket_arrival_airport, "iata_code", None),
                departure_airport_name=ticket_document.get("departure_airport_name") or getattr(ticket_departure_airport, "airport_name", None),
                arrival_airport_name=ticket_document.get("arrival_airport_name") or getattr(ticket_arrival_airport, "airport_name", None),
                operated_by=ticket_document.get("operated_by") or (ticket_flight.airline.airline_name if ticket_flight and ticket_flight.airline else None),
                aircraft_type=ticket_document.get("aircraft_type") or (ticket_flight.aircraft_type if ticket_flight else None),
                duration=ticket_document.get("duration"),
                baggage_allowance_text=ticket_document.get("baggage_allowance_text"),
                services_text=ticket_document.get("services_text"),
                vendor_code=ticket_document.get("vendor_code"),
                locator=ticket_document.get("locator") or ticket.booking_reference,
                check_in_time=ticket_document.get("check_in_time"),
                galileo_reference=ticket_document.get("galileo_reference"),
                consultant_name=ticket_document.get("consultant_name"),
                services_line=ticket_document.get("services_line"),
                status_text=ticket_document.get("status") or ticket.ticket_status,
                stops=ticket_document.get("stops"),
            )
        )

    payments = [
        PaymentShortRead(
            id=payment.id,
            payment_method=payment.payment_method,
            amount=float(payment.amount),
            currency_code=payment.currency_code,
            transaction_id=payment.transaction_id,
            payment_status=payment.payment_status,
            payment_date_at=payment.payment_date_at,
            provider_name=payment.provider_name,
        )
        for payment in order.payments
    ]

    seat_assignments = [
        SeatAssignmentRead(**item)
        for item in meta.get("seat_assignments", [])
        if isinstance(item, dict)
    ]

    baggage_items = [
        BaggageSelectionRead(**item)
        for item in meta.get("services", {}).get("baggage", [])
        if isinstance(item, dict)
    ]

    ticket_document_read = TicketDocumentRead(**ticket_document) if ticket_document else None

    return OrderDetailRead(
        id=order.id,
        user_id=order.user_id,
        flight_id=order.flight_id,
        fare_id=order.fare_id,
        order_number=order.order_number,
        order_date_created_at=order.order_date_created_at,
        order_status=order.order_status,
        total_amount=float(order.total_amount),
        currency_code=order.currency_code,
        payment_deadline=order.payment_deadline,
        comment=order.comment,
        flight_number=flight.flight_number if flight else None,
        departure_datetime=flight.departure_datetime if flight else None,
        arrival_datetime=flight.arrival_datetime if flight else None,
        airline_name=flight.airline.airline_name if flight and flight.airline else None,
        departure_city=departure_airport.city if departure_airport else None,
        arrival_city=arrival_airport.city if arrival_airport else None,
        class_name=service_class.class_name if service_class else None,
        selected_seats=meta.get("selected_seats", []),
        seat_assignments=seat_assignments,
        baggage_kg_total=int(meta.get("baggage_kg_total", 0) or 0),
        baggage_items=baggage_items,
        services=meta.get("services", {}),
        services_total=float(meta.get("services_total", 0) or 0),
        booking_mode=meta.get("booking_mode", "pay_now"),
        ticket_document=ticket_document_read,
        passengers=order.passengers,
        tickets=tickets,
        payments=payments,
    )


def _get_order_or_404(db: Session, order_id: int) -> Order:
    order = _base_order_query(db).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def _release_order_seats_if_needed(db: Session, order: Order) -> None:
    if order.order_status in {"cancelled", "refunded"}:
        return

    flight = db.query(Flight).filter(Flight.id == order.flight_id).first()
    if not flight:
        return

    passengers_count = len(order.passengers or [])
    if passengers_count <= 0:
        return

    flight.available_seats = min(
        int(flight.total_seats or 0),
        int(flight.available_seats or 0) + passengers_count,
    )


@router.get("/", response_model=list[OrderAdminRead])
def get_all_orders(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Order).options(joinedload(Order.user)).order_by(Order.id.desc())

    if is_staff(current_user):
        if search:
            q = f"%{search.strip()}%"
            query = (
                query.join(User, Order.user_id == User.id)
                .filter(
                    Order.order_number.ilike(q)
                    | Order.order_status.ilike(q)
                    | User.username.ilike(q)
                )
            )
    else:
        query = query.filter(Order.user_id == current_user.id)
        if search:
            q = f"%{search.strip()}%"
            query = query.filter(Order.order_number.ilike(q) | Order.order_status.ilike(q))

    orders = query.all()
    return [_serialize_order(order) for order in orders]


@router.post("/", response_model=OrderRead, status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    target_user_id = current_user.id

    if is_staff(current_user) and payload.user_id is not None:
        target_user_id = payload.user_id
        if target_user_id != current_user.id:
            user_exists = db.query(User).filter(User.id == target_user_id).first()
            if not user_exists:
                raise HTTPException(status_code=404, detail="User not found")

    user = db.query(User).filter(User.id == target_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    flight = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
        )
        .filter(Flight.id == payload.flight_id)
        .first()
    )
    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    fare = (
        db.query(Fare)
        .options(joinedload(Fare.service_class))
        .filter(Fare.id == payload.fare_id)
        .first()
    )
    if not fare:
        raise HTTPException(status_code=404, detail="Fare not found")

    if hasattr(fare, "flight_id") and fare.flight_id != payload.flight_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fare does not belong to selected flight",
        )

    passengers_count = len(payload.passengers or [])
    if passengers_count <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one passenger is required",
        )

    if int(flight.available_seats or 0) < passengers_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Not enough available seats",
        )

    booking_mode = _normalize_booking_mode(payload.booking_mode)
    seat_assignments = _normalize_seat_assignments(payload)

    taken_seats = _get_taken_seats_for_flight(db, payload.flight_id)
    for seat_item in seat_assignments:
        if seat_item["seat"] in taken_seats:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Место {seat_item['seat']} уже занято. Обновите страницу и выберите другое место.",
            )

    baggage_items, baggage_kg_total = _normalize_baggage_items(payload, fare)

    services = payload.services or {}
    if not isinstance(services, dict):
        services = {}

    services = dict(services)
    services["baggage"] = baggage_items

    services_total = round(
        _sum_nested_prices(seat_assignments) + _sum_nested_prices(services),
        2,
    )

    fare_price = float(getattr(fare, "price", 0) or 0)
    total_amount = fare_price * passengers_count + services_total
    currency_code = getattr(fare, "currency_code", None) or "XOF"

    payment_deadline = datetime.utcnow() + timedelta(hours=12 if booking_mode == "reserve" else 2)
    ticket_document = _normalize_ticket_document(payload, flight, fare)

    meta = {
        "booking_mode": booking_mode,
        "selected_seats": [item["seat"] for item in seat_assignments],
        "seat_assignments": seat_assignments,
        "baggage_kg_total": baggage_kg_total,
        "services": services,
        "services_total": services_total,
        "ticket_document": ticket_document,
    }

    order = Order(
        user_id=target_user_id,
        flight_id=payload.flight_id,
        fare_id=payload.fare_id,
        order_number=f"ORD-{datetime.utcnow():%Y%m%d%H%M%S}-{uuid4().hex[:6].upper()}",
        order_status="reserved" if booking_mode == "reserve" else "created",
        total_amount=total_amount,
        currency_code=currency_code,
        payment_deadline=payment_deadline,
        comment=json.dumps(meta, ensure_ascii=False),
    )

    flight.available_seats = int(flight.available_seats or 0) - passengers_count

    db.add(order)
    db.flush()

    for passenger_payload in payload.passengers:
        passenger = Passenger(
            order_id=order.id,
            first_name=passenger_payload.first_name,
            last_name=passenger_payload.last_name,
            middle_name=passenger_payload.middle_name,
            birth_date=passenger_payload.birth_date,
            gender=passenger_payload.gender.value if hasattr(passenger_payload.gender, "value") else passenger_payload.gender,
            citizenship=passenger_payload.citizenship,
            document_type=passenger_payload.document_type,
            document_number=passenger_payload.document_number,
            document_expiry_date=passenger_payload.document_expiry_date,
            phone=passenger_payload.phone,
            email=passenger_payload.email,
        )
        db.add(passenger)

    db.commit()
    db.refresh(order)
    return order


@router.get("/{order_id}/detail", response_model=OrderDetailRead)
def get_order_detail(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = _get_order_or_404(db, order_id)
    ensure_owner_or_staff(order.user_id, current_user, "Order")
    return _serialize_order_detail(order)


@router.get("/{order_id}", response_model=OrderAdminRead)
def get_order_by_id(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = _get_order_or_404(db, order_id)
    ensure_owner_or_staff(order.user_id, current_user, "Order")
    return _serialize_order(order)


@router.put("/{order_id}", response_model=OrderAdminRead)
def update_order(
    order_id: int,
    payload: OrderUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    order = _base_order_query(db).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    previous_status = order.order_status
    update_data = payload.model_dump(exclude_unset=True)

    if "order_status" in update_data and hasattr(update_data["order_status"], "value"):
        update_data["order_status"] = update_data["order_status"].value

    for field, value in update_data.items():
        setattr(order, field, value)

    if previous_status not in {"cancelled", "refunded"} and order.order_status in {"cancelled", "refunded"}:
        _release_order_seats_if_needed(db, order)

    db.commit()
    db.refresh(order)

    order = _base_order_query(db).filter(Order.id == order_id).first()
    return _serialize_order(order)


@router.delete("/{order_id}")
def delete_order(
    order_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    order = _base_order_query(db).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    _release_order_seats_if_needed(db, order)

    db.delete(order)
    db.commit()
    return {"message": "Order deleted successfully"}