from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session, joinedload

from app.core.security import get_current_user, require_roles
from app.deps import get_db
from app.models import Flight, Notification, Order, Passenger, Ticket
from app.models.route import Route
from app.models.user import User
from app.schemas.operator_checkin import (
    OperatorCheckInRequest,
    OperatorCheckInResponse,
    OperatorPassengerFlightRead,
)

router = APIRouter(
    prefix="/operator",
    tags=["operator"],
    dependencies=[Depends(require_roles("operator", "admin"))],
)


class CheckInRequest(BaseModel):
    passenger_id: int = Field(..., gt=0)
    flight_id: int = Field(..., gt=0)
    seat_number: str = Field(..., min_length=1, max_length=10)


class BulkStatusUpdateRequest(BaseModel):
    order_ids: list[int]
    new_status: str


class BulkDeleteRequest(BaseModel):
    order_ids: list[int]


VALID_ORDER_STATUSES = {
    "created",
    "reserved",
    "paid",
    "ticketed",
    "cancelled",
    "refunded",
}


def require_operator_or_admin(current_user: User) -> User:
    if current_user.role not in {"operator", "admin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав для выполнения операции.",
        )
    return current_user


def _normalize_seat(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip().upper().replace(" ", "")
    return normalized or None


def _get_departure_city(flight: Flight | None) -> str | None:
    if not flight:
        return None
    route = getattr(flight, "route", None)
    if route and getattr(route, "departure_airport", None):
        return getattr(route.departure_airport, "city", None)
    return None


def _get_arrival_city(flight: Flight | None) -> str | None:
    if not flight:
        return None
    route = getattr(flight, "route", None)
    if route and getattr(route, "arrival_airport", None):
        return getattr(route.arrival_airport, "city", None)
    return None


def _operator_order_query(db: Session):
    return db.query(Order).options(
        joinedload(Order.user),
        joinedload(Order.flight).joinedload(Flight.airline),
        joinedload(Order.flight)
        .joinedload(Flight.route)
        .joinedload(Route.departure_airport),
        joinedload(Order.flight)
        .joinedload(Flight.route)
        .joinedload(Route.arrival_airport),
        joinedload(Order.passengers),
        joinedload(Order.tickets),
    )


def _derive_flight_status(
    departure_datetime: datetime | None,
    arrival_datetime: datetime | None,
    delay_minutes: int = 0,
    explicit_status: str | None = None,
) -> str:
    if explicit_status:
        normalized = str(explicit_status).strip().lower()
        if normalized in {
            "scheduled",
            "boarding",
            "final_call",
            "departed",
            "arrived",
            "delayed",
            "cancelled",
        }:
            return normalized

    now = datetime.utcnow()

    if departure_datetime is None:
        return "scheduled"

    effective_departure = departure_datetime + timedelta(minutes=delay_minutes or 0)

    if delay_minutes and now < effective_departure:
        # если задержка есть и вылет ещё впереди, статус можно показывать delayed
        if effective_departure - now > timedelta(minutes=45):
            return "delayed"

    if arrival_datetime and now >= arrival_datetime:
        return "arrived"

    if now >= effective_departure:
        return "departed"

    minutes_to_departure = int((effective_departure - now).total_seconds() // 60)

    if minutes_to_departure <= 10:
        return "final_call"

    if minutes_to_departure <= 40:
        return "boarding"

    return "scheduled"

@router.get("/orders")
def get_all_orders(
    skip: int = 0,
    limit: int = 100,
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    min_amount: Optional[float] = None,
    max_amount: Optional[float] = None,
    db: Session = Depends(get_db),
):
    query = _operator_order_query(db)

    if status_filter:
        query = query.filter(Order.order_status == status_filter)

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(Order.order_number.ilike(q))

    if date_from:
        try:
            start_value = datetime.combine(date.fromisoformat(date_from), time.min)
            query = query.filter(Order.order_date_created_at >= start_value)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date_from")

    if date_to:
        try:
            end_value = datetime.combine(date.fromisoformat(date_to), time.max)
            query = query.filter(Order.order_date_created_at <= end_value)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date_to")

    if min_amount is not None:
        query = query.filter(Order.total_amount >= min_amount)

    if max_amount is not None:
        query = query.filter(Order.total_amount <= max_amount)

    orders = (
        query.order_by(desc(Order.order_date_created_at))
        .offset(skip)
        .limit(limit)
        .all()
    )

    response = []
    for order in orders:
        flight = order.flight
        route = flight.route if flight else None
        departure_airport = route.departure_airport if route else None
        arrival_airport = route.arrival_airport if route else None

        response.append(
            {
                "id": order.id,
                "order_number": order.order_number,
                "order_status": order.order_status,
                "total_amount": float(order.total_amount),
                "currency_code": order.currency_code,
                "order_date_created_at": order.order_date_created_at,
                "payment_deadline": order.payment_deadline,
                "username": order.user.username if order.user else None,
                "passengers": [
                    {
                        "id": passenger.id,
                        "first_name": passenger.first_name,
                        "last_name": passenger.last_name,
                        "document_number": passenger.document_number,
                    }
                    for passenger in order.passengers
                ],
                "tickets": [
                    {
                        "id": ticket.id,
                        "ticket_number": ticket.ticket_number,
                        "seat_number": ticket.seat_number,
                        "ticket_status": ticket.ticket_status,
                    }
                    for ticket in order.tickets
                ],
                "flight": {
                    "id": flight.id,
                    "flight_number": flight.flight_number,
                    "departure_datetime": flight.departure_datetime,
                    "arrival_datetime": flight.arrival_datetime,
                    "departure_city": departure_airport.city if departure_airport else None,
                    "arrival_city": arrival_airport.city if arrival_airport else None,
                }
                if flight
                else None,
            }
        )

    return response


@router.get("/orders/stats")
def get_order_stats(db: Session = Depends(get_db)):
    total_orders = db.query(Order).count()
    pending_orders = (
        db.query(Order)
        .filter(Order.order_status.in_(["created", "reserved"]))
        .count()
    )
    paid_orders = (
        db.query(Order)
        .filter(Order.order_status.in_(["paid", "ticketed"]))
        .count()
    )
    ticketed_orders = db.query(Order).filter(Order.order_status == "ticketed").count()
    cancelled_orders = db.query(Order).filter(Order.order_status == "cancelled").count()
    total_tickets = db.query(Ticket).count()

    return {
        "total_orders": total_orders,
        "pending_orders": pending_orders,
        "paid_orders": paid_orders,
        "ticketed_orders": ticketed_orders,
        "cancelled_orders": cancelled_orders,
        "total_tickets": total_tickets,
    }


@router.get("/orders/{order_id}")
def get_order_detail(order_id: int, db: Session = Depends(get_db)):
    order = _operator_order_query(db).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    flight = order.flight
    route = flight.route if flight else None
    departure_airport = route.departure_airport if route else None
    arrival_airport = route.arrival_airport if route else None

    return {
        "id": order.id,
        "order_number": order.order_number,
        "order_status": order.order_status,
        "total_amount": float(order.total_amount),
        "currency_code": order.currency_code,
        "order_date_created_at": order.order_date_created_at,
        "payment_deadline": order.payment_deadline,
        "comment": order.comment,
        "username": order.user.username if order.user else None,
        "passengers": [
            {
                "id": passenger.id,
                "first_name": passenger.first_name,
                "last_name": passenger.last_name,
                "document_number": passenger.document_number,
            }
            for passenger in order.passengers
        ],
        "tickets": [
            {
                "id": ticket.id,
                "ticket_number": ticket.ticket_number,
                "seat_number": ticket.seat_number,
                "ticket_status": ticket.ticket_status,
            }
            for ticket in order.tickets
        ],
        "flight": {
            "id": flight.id,
            "flight_number": flight.flight_number,
            "departure_datetime": flight.departure_datetime,
            "arrival_datetime": flight.arrival_datetime,
            "departure_city": departure_airport.city if departure_airport else None,
            "arrival_city": arrival_airport.city if arrival_airport else None,
        }
        if flight
        else None,
    }


@router.put("/orders/{order_id}/status")
def update_order_status(
    order_id: int,
    new_status: str = Query(...),
    db: Session = Depends(get_db),
):
    if new_status not in VALID_ORDER_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid order status")

    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order.order_status = new_status
    db.commit()
    db.refresh(order)

    return {
        "message": "Order status updated successfully",
        "order_id": order.id,
        "new_status": order.order_status,
    }


@router.put("/orders/bulk-status")
def bulk_update_order_status(
    payload: BulkStatusUpdateRequest,
    db: Session = Depends(get_db),
):
    if payload.new_status not in VALID_ORDER_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid order status")

    orders = db.query(Order).filter(Order.id.in_(payload.order_ids)).all()
    for order in orders:
        order.order_status = payload.new_status

    db.commit()
    return {"updated": len(orders)}


@router.delete("/orders/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    db.delete(order)
    db.commit()
    return {"message": "Order deleted successfully"}


@router.delete("/orders/bulk-delete")
def bulk_delete_orders(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
):
    orders = db.query(Order).filter(Order.id.in_(payload.order_ids)).all()
    deleted = len(orders)

    for order in orders:
        db.delete(order)

    db.commit()
    return {"deleted": deleted}


@router.get("/search-passenger")
def search_passenger(
    query: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    q = f"%{query.strip()}%"
    passengers = (
        db.query(Passenger)
        .filter(
            or_(
                Passenger.first_name.ilike(q),
                Passenger.last_name.ilike(q),
                Passenger.document_number.ilike(q),
            )
        )
        .order_by(Passenger.id.desc())
        .limit(20)
        .all()
    )

    return [
        {
            "id": passenger.id,
            "first_name": passenger.first_name,
            "last_name": passenger.last_name,
            "document_number": passenger.document_number,
            "order_id": passenger.order_id,
        }
        for passenger in passengers
    ]


@router.post("/check-in", response_model=OperatorCheckInResponse)
def check_in_passenger(
    payload: OperatorCheckInRequest = Body(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user = require_operator_or_admin(current_user)

    passenger = db.query(Passenger).filter(Passenger.id == payload.passenger_id).first()
    if not passenger:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Пассажир не найден.",
        )

    flight = db.query(Flight).filter(Flight.id == payload.flight_id).first()
    if not flight:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Рейс не найден.",
        )

    ticket = (
        db.query(Ticket)
        .filter(
            Ticket.passenger_id == payload.passenger_id,
            Ticket.flight_id == payload.flight_id,
        )
        .first()
    )
    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="У выбранного пассажира нет билета на этот рейс.",
        )

    if ticket.ticket_status in {"void", "refunded"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Регистрация невозможна для билета с текущим статусом.",
        )

    normalized_seat = _normalize_seat(payload.seat_number)
    if not normalized_seat:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Место не указано.",
        )

    seat_taken = (
        db.query(Ticket)
        .filter(
            Ticket.flight_id == payload.flight_id,
            Ticket.seat_number == normalized_seat,
            Ticket.id != ticket.id,
            Ticket.ticket_status.in_(["issued", "used"]),
        )
        .first()
    )
    if seat_taken:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Это место уже занято другим пассажиром.",
        )

    ticket.seat_number = normalized_seat

    db.commit()
    db.refresh(ticket)

    return OperatorCheckInResponse(
        message="Регистрация пассажира выполнена успешно.",
        ticket_id=ticket.id,
        ticket_number=ticket.ticket_number,
        passenger_id=ticket.passenger_id,
        flight_id=ticket.flight_id,
        seat_number=ticket.seat_number or normalized_seat,
        ticket_status=ticket.ticket_status,
    )


@router.post("/tickets/{ticket_id}/check-in")
def check_in_ticket(
    ticket_id: int,
    seat_number: Optional[str] = None,
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )

    if seat_number:
        ticket.seat_number = _normalize_seat(seat_number)
    ticket.ticket_status = "used"

    db.commit()
    db.refresh(ticket)

    return {
        "message": "Passenger checked in successfully",
        "ticket_id": ticket.id,
        "seat_number": ticket.seat_number,
    }


@router.get("/flights/today")
def get_today_flights(db: Session = Depends(get_db)):
    today = date.today()
    start_value = datetime.combine(today, time.min)
    end_value = datetime.combine(today, time.max)

    flights = (
        db.query(Flight)
        .options(
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
        )
        .filter(
            Flight.departure_datetime >= start_value,
            Flight.departure_datetime <= end_value,
        )
        .order_by(Flight.departure_datetime.asc())
        .all()
    )

    result = []

    for flight in flights:
        route = flight.route
        departure_airport = route.departure_airport if route else None
        arrival_airport = route.arrival_airport if route else None

        delay_minutes = int(getattr(flight, "delay_minutes", 0) or 0)
        explicit_status = getattr(flight, "flight_status", None)

        result.append(
            {
                "id": flight.id,
                "flight_number": flight.flight_number,
                "departure_datetime": flight.departure_datetime,
                "arrival_datetime": flight.arrival_datetime,
                "departure_city": departure_airport.city if departure_airport else None,
                "arrival_city": arrival_airport.city if arrival_airport else None,
                "departure_airport_code": departure_airport.iata_code if departure_airport else None,
                "arrival_airport_code": arrival_airport.iata_code if arrival_airport else None,
                "available_seats": getattr(flight, "available_seats", None),
                "total_seats": getattr(flight, "total_seats", None),

                # новые поля для табло
                "terminal": getattr(flight, "terminal", None) or "T1",
                "gate": getattr(flight, "gate", None) or "A1",
                "checkin_desks": getattr(flight, "checkin_desks", None) or "01-06",
                "delay_minutes": delay_minutes,
                "flight_status": _derive_flight_status(
                    departure_datetime=flight.departure_datetime,
                    arrival_datetime=flight.arrival_datetime,
                    delay_minutes=delay_minutes,
                    explicit_status=explicit_status,
                ),
            }
        )

    return result


@router.get(
    "/passengers/{passenger_id}/check-in-flights",
    response_model=list[OperatorPassengerFlightRead],
)
def get_passenger_checkin_flights(
    passenger_id: int,
    window_before_hours: int = Query(12, ge=0, le=48),
    window_after_hours: int = Query(48, ge=1, le=168),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user = require_operator_or_admin(current_user)

    passenger = db.query(Passenger).filter(Passenger.id == passenger_id).first()
    if not passenger:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Пассажир не найден.",
        )

    now = datetime.utcnow()
    window_start = now - timedelta(hours=window_before_hours)
    window_end = now + timedelta(hours=window_after_hours)

    tickets = (
        db.query(Ticket)
        .options(
            joinedload(Ticket.flight)
            .joinedload(Flight.route)
            .joinedload(Route.departure_airport),
            joinedload(Ticket.flight)
            .joinedload(Flight.route)
            .joinedload(Route.arrival_airport),
        )
        .join(Flight, Flight.id == Ticket.flight_id)
        .filter(
            Ticket.passenger_id == passenger_id,
            Ticket.ticket_status.in_(["issued", "used"]),
            Flight.departure_datetime >= window_start,
            Flight.departure_datetime <= window_end,
        )
        .order_by(Flight.departure_datetime.asc())
        .all()
    )

    return [
        OperatorPassengerFlightRead(
            flight_id=ticket.flight_id,
            ticket_id=ticket.id,
            ticket_number=ticket.ticket_number,
            flight_number=ticket.flight.flight_number if ticket.flight else None,
            departure_city=ticket.flight.route.departure_airport.city
            if ticket.flight and ticket.flight.route and ticket.flight.route.departure_airport
            else None,
            arrival_city=ticket.flight.route.arrival_airport.city
            if ticket.flight and ticket.flight.route and ticket.flight.route.arrival_airport
            else None,
            departure_datetime=ticket.flight.departure_datetime if ticket.flight else None,
            arrival_datetime=ticket.flight.arrival_datetime if ticket.flight else None,
            seat_number=ticket.seat_number,
            ticket_status=ticket.ticket_status,
        )
        for ticket in tickets
    ]


@router.get("/flights/{flight_id}/occupied-seats")
def get_occupied_seats_for_checkin(
    flight_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user = require_operator_or_admin(current_user)

    flight = db.query(Flight).filter(Flight.id == flight_id).first()
    if not flight:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Рейс не найден.",
        )

    rows = (
        db.query(Ticket.seat_number)
        .filter(
            Ticket.flight_id == flight_id,
            Ticket.seat_number.isnot(None),
            Ticket.ticket_status.in_(["issued", "used"]),
        )
        .all()
    )

    occupied_seats = sorted(
        {
            _normalize_seat(row[0])
            for row in rows
            if row[0] is not None and _normalize_seat(row[0]) is not None
        }
    )

    return {
        "flight_id": flight_id,
        "occupied_seats": occupied_seats,
    }


@router.get("/notifications")
def get_notifications(db: Session = Depends(get_db)):
    recent_orders = (
        db.query(Order)
        .order_by(desc(Order.order_date_created_at))
        .limit(10)
        .all()
    )
    recent_notifications = (
        db.query(Notification)
        .order_by(desc(Notification.sent_date_at))
        .limit(10)
        .all()
    )

    return {
        "recent_orders": [
            {
                "order_id": o.id,
                "order_number": o.order_number,
                "status": o.order_status,
            }
            for o in recent_orders
        ],
        "recent_notifications": [
            {
                "id": n.id,
                "user_id": n.user_id,
                "type": n.notification_type,
                "message": n.message_text,
            }
            for n in recent_notifications
        ],
    }