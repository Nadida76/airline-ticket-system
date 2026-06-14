from __future__ import annotations

import json
import secrets
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.order import Order
from app.models.ticket import Ticket


def _safe_parse_comment(comment: str | None) -> dict[str, Any]:
    if not comment or not isinstance(comment, str):
        return {}
    try:
        parsed = json.loads(comment)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _generate_ticket_number(db: Session) -> str:
    # Формат можно поменять под ваши требования
    # Главное, чтобы был уникальный ticket_number
    while True:
        candidate = f"ETKT-{secrets.token_hex(6).upper()}"
        exists = db.query(Ticket.id).filter(Ticket.ticket_number == candidate).first()
        if not exists:
            return candidate


def _extract_seat_candidates(order: Order) -> list[str | None]:
    meta = _safe_parse_comment(getattr(order, "comment", None))

    seat_assignments = meta.get("seat_assignments")
    if isinstance(seat_assignments, list) and seat_assignments:
        seats: list[str | None] = []
        for item in seat_assignments:
            if isinstance(item, dict):
                seat = item.get("seat")
                seats.append(str(seat).strip().upper() if seat else None)
            else:
                seats.append(None)
        return seats

    selected_seats = meta.get("selected_seats")
    if isinstance(selected_seats, list) and selected_seats:
        return [
            str(seat).strip().upper() if seat else None
            for seat in selected_seats
        ]

    return []


def _is_seat_free(db: Session, flight_id: int, seat_number: str, exclude_ticket_id: int | None = None) -> bool:
    query = db.query(Ticket).filter(
        Ticket.flight_id == flight_id,
        Ticket.seat_number == seat_number,
        Ticket.ticket_status.in_(["issued", "used"]),
    )

    if exclude_ticket_id:
        query = query.filter(Ticket.id != exclude_ticket_id)

    occupied = query.first()
    return occupied is None


def issue_tickets_for_paid_order(db: Session, order_id: int) -> list[Ticket]:
    """
    Идемпотентный выпуск билетов:
    - повторный вызов не создаёт дублей
    - создаёт билеты только для тех пассажиров, у которых их ещё нет
    - если заказ уже ticketed и билеты есть, просто возвращает их
    """

    order = (
        db.query(Order)
        .options(
            joinedload(Order.passengers),
            joinedload(Order.tickets),
            joinedload(Order.payments),
        )
        .filter(Order.id == order_id)
        .first()
    )

    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заказ не найден.",
        )

    order_status = str(getattr(order, "order_status", "")).lower()
    if order_status in {"cancelled", "refunded"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Для отменённого или возвращённого заказа выпуск билетов невозможен.",
        )

    passengers = list(getattr(order, "passengers", []) or [])
    if not passengers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="У заказа нет пассажиров. Выпуск билетов невозможен.",
        )

    flight_id = getattr(order, "flight_id", None)
    fare_id = getattr(order, "fare_id", None)

    if not flight_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="У заказа отсутствует flight_id. Выпуск билетов невозможен.",
        )

    if not fare_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="У заказа отсутствует fare_id. Выпуск билетов невозможен.",
        )

    existing_tickets = list(getattr(order, "tickets", []) or [])
    existing_by_passenger = {ticket.passenger_id: ticket for ticket in existing_tickets}

    seat_candidates = _extract_seat_candidates(order)
    result_tickets: list[Ticket] = []

    for index, passenger in enumerate(passengers):
        seat_candidate = seat_candidates[index] if index < len(seat_candidates) else None

        existing_ticket = existing_by_passenger.get(passenger.id)
        if existing_ticket:
            # Мягко дозаполняем место, если билет уже есть, а места ещё нет
            if (
                not existing_ticket.seat_number
                and seat_candidate
                and _is_seat_free(db, flight_id, seat_candidate, exclude_ticket_id=existing_ticket.id)
            ):
                existing_ticket.seat_number = seat_candidate

            result_tickets.append(existing_ticket)
            continue

        seat_to_save = None
        if seat_candidate and _is_seat_free(db, flight_id, seat_candidate):
            seat_to_save = seat_candidate

        new_ticket = Ticket(
            order_id=order.id,
            passenger_id=passenger.id,
            flight_id=flight_id,
            fare_id=fare_id,
            ticket_number=_generate_ticket_number(db),
            booking_reference=getattr(order, "order_number", None),
            seat_number=seat_to_save,
            baggage_count=0,
            ticket_status="issued",
        )

        db.add(new_ticket)
        result_tickets.append(new_ticket)

    # важно: получить id у новых билетов до commit
    db.flush()

    # если билеты появились, переводим заказ в ticketed
    if result_tickets:
        order.order_status = "ticketed"

    return result_tickets