from __future__ import annotations

from math import ceil
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, aliased
import csv
import io
from datetime import datetime

from app.core.security import ensure_owner_or_staff, get_current_user, require_roles
from app.deps import get_db
from app.models.airport import Airport
from app.models.fare import Fare
from app.models.flight import Flight
from app.models.order import Order
from app.models.passenger import Passenger
from app.models.route import Route
from app.models.service_class import ServiceClass
from app.models.ticket import Ticket
from app.models.ticket_history import TicketHistory
from app.models.user import User
from app.schemas.ticket import (
    TicketAdminRead,
    TicketAssignSeatRequest,
    TicketBulkActionResponse,
    TicketBulkIdsRequest,
    TicketBulkVoidRequest,
    TicketExportRequest,
    TicketListResponse,
    TicketMarkUsedRequest,
    TicketRefundRequest,
    TicketUpdate,
    TicketVoidRequest,
)
from app.schemas.ticket_history import TicketHistoryListResponse, TicketHistoryRead
from fastapi.responses import StreamingResponse

router = APIRouter(prefix="/tickets", tags=["tickets"])


def _normalize_booking_reference(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = str(value).strip().upper().replace(" ", "")
    return cleaned or None


def _normalize_seat_number(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = str(value).strip().upper().replace(" ", "")
    return cleaned or None


def _ticket_query(db: Session):
    return db.query(Ticket).options(
        joinedload(Ticket.order),
        joinedload(Ticket.passenger),
        joinedload(Ticket.flight).joinedload(Flight.airline),
        joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.departure_airport),
        joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.arrival_airport),
        joinedload(Ticket.fare).joinedload(Fare.service_class),
    )


def _ticket_list_query(db: Session):
    departure_airport = aliased(Airport)
    arrival_airport = aliased(Airport)

    query = (
        db.query(Ticket)
        .outerjoin(Order, Ticket.order_id == Order.id)
        .outerjoin(Passenger, Ticket.passenger_id == Passenger.id)
        .outerjoin(Flight, Ticket.flight_id == Flight.id)
        .outerjoin(Route, Flight.route_id == Route.id)
        .outerjoin(departure_airport, Route.departure_airport_id == departure_airport.id)
        .outerjoin(arrival_airport, Route.arrival_airport_id == arrival_airport.id)
        .outerjoin(Fare, Ticket.fare_id == Fare.id)
        
        .options(
            joinedload(Ticket.order),
            joinedload(Ticket.passenger),
            joinedload(Ticket.flight).joinedload(Flight.airline),
            joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Ticket.flight).joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Ticket.fare).joinedload(Fare.service_class),
        )
    )

    return query, departure_airport, arrival_airport


def _serialize_ticket(ticket: Ticket) -> TicketAdminRead:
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

    flight = ticket.flight
    route = flight.route if flight else None
    airline = flight.airline if flight else None
    fare = ticket.fare
    service_class = fare.service_class if fare else None

    departure_airport = route.departure_airport if route else None
    arrival_airport = route.arrival_airport if route else None

    duration = None
    if flight and flight.departure_datetime and flight.arrival_datetime:
        delta = flight.arrival_datetime - flight.departure_datetime
        total_minutes = int(delta.total_seconds() // 60)
        if total_minutes > 0:
            hours = total_minutes // 60
            minutes = total_minutes % 60
            duration = f"{hours}h {minutes}m" if hours > 0 else f"{minutes}m"

    return TicketAdminRead(
        id=ticket.id,
        order_id=ticket.order_id,
        passenger_id=ticket.passenger_id,
        flight_id=ticket.flight_id,
        fare_id=ticket.fare_id,
        ticket_number=ticket.ticket_number,
        booking_reference=ticket.booking_reference,
        seat_number=ticket.seat_number,
        baggage_count=ticket.baggage_count,
        ticket_status=ticket.ticket_status,
        issued_at=ticket.issued_at,
        order_number=ticket.order.order_number if ticket.order else None,
        passenger_name=passenger_name,
        flight_number=flight.flight_number if flight else None,
        departure_city=departure_airport.city if departure_airport else None,
        arrival_city=arrival_airport.city if arrival_airport else None,
        departure_airport_code=departure_airport.iata_code if departure_airport else None,
        arrival_airport_code=arrival_airport.iata_code if arrival_airport else None,
        departure_airport_name=departure_airport.airport_name if departure_airport else None,
        arrival_airport_name=arrival_airport.airport_name if arrival_airport else None,
        airline_name=airline.airline_name if airline else None,
        class_name=service_class.class_name if service_class else None,
        departure_datetime=flight.departure_datetime if flight else None,
        arrival_datetime=flight.arrival_datetime if flight else None,
        aircraft_type=flight.aircraft_type if flight else None,
        duration=duration,
    )


def _serialize_history(item: TicketHistory) -> TicketHistoryRead:
    return TicketHistoryRead(
        id=item.id,
        ticket_id=item.ticket_id,
        action_type=item.action_type,
        old_value=item.old_value,
        new_value=item.new_value,
        reason=item.reason,
        comment=item.comment,
        performed_by_user_id=item.performed_by_user_id,
        performed_by_username=item.performed_by.username if item.performed_by else None,
        performed_at=item.performed_at,
    )


def _ensure_ticket_access(ticket: Ticket, current_user: User) -> None:
    owner_user_id = ticket.order.user_id if ticket.order else None
    ensure_owner_or_staff(owner_user_id, current_user, "Ticket")


def _get_ticket_or_404(db: Session, ticket_id: int) -> Ticket:
    ticket = _ticket_query(db).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


def _create_ticket_history(
    db: Session,
    *,
    ticket_id: int,
    action_type: str,
    old_value: str | None = None,
    new_value: str | None = None,
    reason: str | None = None,
    comment: str | None = None,
    current_user: User | None = None,
) -> None:
    row = TicketHistory(
        ticket_id=ticket_id,
        action_type=action_type,
        old_value=old_value,
        new_value=new_value,
        reason=reason,
        comment=comment,
        performed_by_user_id=current_user.id if current_user else None,
    )
    db.add(row)


def _get_bulk_tickets(db: Session, ticket_ids: list[int]) -> list[Ticket]:
    unique_ids = []
    seen = set()

    for ticket_id in ticket_ids:
        if ticket_id not in seen:
            seen.add(ticket_id)
            unique_ids.append(ticket_id)

    if not unique_ids:
        return []

    tickets = (
        _ticket_query(db)
        .filter(Ticket.id.in_(unique_ids))
        .all()
    )

    ticket_map = {ticket.id: ticket for ticket in tickets}
    return [ticket_map[ticket_id] for ticket_id in unique_ids if ticket_id in ticket_map]


def _build_bulk_action_response(results: list[dict]) -> TicketBulkActionResponse:
    success_count = sum(1 for item in results if item["success"])
    failed_count = len(results) - success_count

    return TicketBulkActionResponse(
        total_requested=len(results),
        success_count=success_count,
        failed_count=failed_count,
        results=results,
    )


def _ticket_export_row(ticket: Ticket) -> list[str]:
    flight = ticket.flight
    route = flight.route if flight else None
    departure_airport = route.departure_airport if route else None
    arrival_airport = route.arrival_airport if route else None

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

    route_label = "—"
    if departure_airport or arrival_airport:
        route_label = (
            f"{departure_airport.city if departure_airport else '—'} -> "
            f"{arrival_airport.city if arrival_airport else '—'}"
        )

    return [
        str(ticket.id),
        ticket.ticket_number or "",
        ticket.order.order_number if ticket.order else "",
        passenger_name or "",
        flight.flight_number if flight else "",
        route_label,
        departure_airport.iata_code if departure_airport else "",
        arrival_airport.iata_code if arrival_airport else "",
        flight.departure_datetime.isoformat(sep=" ") if flight and flight.departure_datetime else "",
        flight.arrival_datetime.isoformat(sep=" ") if flight and flight.arrival_datetime else "",
        ticket.seat_number or "",
        str(ticket.baggage_count or 0),
        ticket.ticket_status or "",
        ticket.booking_reference or "",
        ticket.fare.service_class.class_name if ticket.fare and ticket.fare.service_class else "",
        flight.airline.airline_name if flight and flight.airline else "",
        ticket.issued_at.isoformat(sep=" ") if ticket.issued_at else "",
    ]

@router.get("", response_model=TicketListResponse)
def get_all_tickets(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    sort_by: Literal[
        "issued_at",
        "ticket_number",
        "ticket_status",
        "departure_datetime",
        "passenger_name",
        "order_number",
    ] = Query(default="issued_at"),
    sort_dir: Literal["asc", "desc"] = Query(default="desc"),
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin", "operator")),
):
    query, departure_airport, arrival_airport = _ticket_list_query(db)

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Ticket.ticket_number.ilike(q),
                Ticket.booking_reference.ilike(q),
                Ticket.ticket_status.ilike(q),
                Order.order_number.ilike(q),
                Flight.flight_number.ilike(q),
                Passenger.first_name.ilike(q),
                Passenger.last_name.ilike(q),
                Passenger.middle_name.ilike(q),
                Passenger.document_number.ilike(q),
                departure_airport.city.ilike(q),
                arrival_airport.city.ilike(q),
                departure_airport.iata_code.ilike(q),
                arrival_airport.iata_code.ilike(q),
                ServiceClass.class_name.ilike(q),
            )
        )

    if status_filter:
        query = query.filter(Ticket.ticket_status == status_filter)

    sort_map = {
        "issued_at": Ticket.issued_at,
        "ticket_number": Ticket.ticket_number,
        "ticket_status": Ticket.ticket_status,
        "departure_datetime": Flight.departure_datetime,
        "passenger_name": Passenger.last_name,
        "order_number": Order.order_number,
    }
    sort_column = sort_map[sort_by]

    if sort_dir == "asc":
        query = query.order_by(sort_column.asc(), Ticket.id.asc())
    else:
        query = query.order_by(sort_column.desc(), Ticket.id.desc())

    total = query.order_by(None).count()
    pages = max(1, ceil(total / page_size)) if total else 1

    items = (
        query.offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return TicketListResponse(
        items=[_serialize_ticket(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )


@router.get("/number/{ticket_number}", response_model=TicketAdminRead)
def get_ticket_by_number(
    ticket_number: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = _ticket_query(db).filter(Ticket.ticket_number == ticket_number).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    _ensure_ticket_access(ticket, current_user)
    return _serialize_ticket(ticket)


@router.get("/order/{order_id}", response_model=list[TicketAdminRead])
def get_tickets_by_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tickets = (
        _ticket_query(db)
        .filter(Ticket.order_id == order_id)
        .order_by(Ticket.id.asc())
        .all()
    )
    if tickets:
        _ensure_ticket_access(tickets[0], current_user)
    return [_serialize_ticket(ticket) for ticket in tickets]


@router.get("/{ticket_id}/history", response_model=TicketHistoryListResponse)
def get_ticket_history(
    ticket_id: int,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    _ensure_ticket_access(ticket, current_user)

    query = (
        db.query(TicketHistory)
        .options(joinedload(TicketHistory.performed_by))
        .filter(TicketHistory.ticket_id == ticket_id)
        .order_by(TicketHistory.performed_at.desc(), TicketHistory.id.desc())
    )

    total = query.order_by(None).count()
    pages = max(1, ceil(total / page_size)) if total else 1

    items = (
        query.offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return TicketHistoryListResponse(
        items=[_serialize_history(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.post("/{ticket_id}/assign-seat", response_model=TicketAdminRead)
def assign_seat_to_ticket(
    ticket_id: int,
    payload: TicketAssignSeatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: object = Depends(require_roles("admin", "operator")),
):
    ticket = _get_ticket_or_404(db, ticket_id)

    normalized_seat = _normalize_seat_number(payload.seat_number)
    if not normalized_seat:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Seat number is required",
        )

    if ticket.ticket_status != "issued":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Назначение места разрешено только для билета со статусом issued",
        )

    seat_taken = (
        db.query(Ticket)
        .filter(
            Ticket.flight_id == ticket.flight_id,
            Ticket.seat_number == normalized_seat,
            Ticket.id != ticket.id,
            Ticket.ticket_status.in_(["issued", "used"]),
        )
        .first()
    )
    if seat_taken:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Это место уже занято на данном рейсе",
        )

    old_value = ticket.seat_number
    ticket.seat_number = normalized_seat

    _create_ticket_history(
        db,
        ticket_id=ticket.id,
        action_type="assign_seat",
        old_value=old_value,
        new_value=normalized_seat,
        comment=payload.comment,
        current_user=current_user,
    )

    db.commit()
    db.refresh(ticket)

    ticket = _get_ticket_or_404(db, ticket_id)
    return _serialize_ticket(ticket)


@router.post("/{ticket_id}/void", response_model=TicketAdminRead)
def void_ticket(
    ticket_id: int,
    payload: TicketVoidRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: object = Depends(require_roles("admin", "operator")),
):
    ticket = _get_ticket_or_404(db, ticket_id)

    if ticket.ticket_status == "used":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя аннулировать уже использованный билет",
        )
    if ticket.ticket_status == "refunded":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя аннулировать уже возвращённый билет",
        )
    if ticket.ticket_status == "void":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Билет уже аннулирован",
        )

    old_status = ticket.ticket_status
    ticket.ticket_status = "void"

    _create_ticket_history(
        db,
        ticket_id=ticket.id,
        action_type="void",
        old_value=old_status,
        new_value="void",
        reason=payload.reason,
        comment=payload.comment,
        current_user=current_user,
    )

    db.commit()
    db.refresh(ticket)

    ticket = _get_ticket_or_404(db, ticket_id)
    return _serialize_ticket(ticket)


@router.post("/bulk-void", response_model=TicketBulkActionResponse)
def bulk_void_tickets(
    payload: TicketBulkVoidRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: object = Depends(require_roles("admin", "operator")),
):
    tickets = _get_bulk_tickets(db, payload.ticket_ids)

    found_ids = {ticket.id for ticket in tickets}
    results: list[dict] = []

    for requested_id in payload.ticket_ids:
        if requested_id not in found_ids:
            results.append(
                {
                    "ticket_id": requested_id,
                    "ticket_number": None,
                    "success": False,
                    "message": "Ticket not found",
                    "status_before": None,
                    "status_after": None,
                }
            )

    for ticket in tickets:
        status_before = ticket.ticket_status

        if ticket.ticket_status == "used":
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "Нельзя аннулировать использованный билет",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        if ticket.ticket_status == "refunded":
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "Нельзя аннулировать возвращённый билет",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        if ticket.ticket_status == "void":
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "Билет уже аннулирован",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        ticket.ticket_status = "void"

        _create_ticket_history(
            db,
            ticket_id=ticket.id,
            action_type="void",
            old_value=status_before,
            new_value="void",
            reason=payload.reason,
            comment=payload.comment,
            current_user=current_user,
        )

        results.append(
            {
                "ticket_id": ticket.id,
                "ticket_number": ticket.ticket_number,
                "success": True,
                "message": "Билет аннулирован",
                "status_before": status_before,
                "status_after": "void",
            }
        )

    db.commit()
    return _build_bulk_action_response(results)


@router.post("/{ticket_id}/refund", response_model=TicketAdminRead)
def refund_ticket(
    ticket_id: int,
    payload: TicketRefundRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: object = Depends(require_roles("admin", "operator")),
):
    ticket = _get_ticket_or_404(db, ticket_id)

    if ticket.ticket_status == "used":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя оформить возврат для уже использованного билета",
        )
    if ticket.ticket_status == "void":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя оформить возврат для аннулированного билета",
        )
    if ticket.ticket_status == "refunded":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Билет уже возвращён",
        )

    old_status = ticket.ticket_status
    ticket.ticket_status = "refunded"

    _create_ticket_history(
        db,
        ticket_id=ticket.id,
        action_type="refund",
        old_value=old_status,
        new_value="refunded",
        reason=payload.reason,
        comment=payload.comment,
        current_user=current_user,
    )

    db.commit()
    db.refresh(ticket)

    ticket = _get_ticket_or_404(db, ticket_id)
    return _serialize_ticket(ticket)


@router.post("/bulk-mark-used", response_model=TicketBulkActionResponse)
def bulk_mark_used_tickets(
    payload: TicketBulkIdsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: object = Depends(require_roles("admin", "operator")),
):
    tickets = _get_bulk_tickets(db, payload.ticket_ids)

    found_ids = {ticket.id for ticket in tickets}
    results: list[dict] = []

    for requested_id in payload.ticket_ids:
        if requested_id not in found_ids:
            results.append(
                {
                    "ticket_id": requested_id,
                    "ticket_number": None,
                    "success": False,
                    "message": "Ticket not found",
                    "status_before": None,
                    "status_after": None,
                }
            )

    for ticket in tickets:
        status_before = ticket.ticket_status

        if ticket.ticket_status == "used":
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "Билет уже отмечен как использованный",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        if ticket.ticket_status != "issued":
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "Отметить used можно только билет со статусом issued",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        if not ticket.seat_number:
            results.append(
                {
                    "ticket_id": ticket.id,
                    "ticket_number": ticket.ticket_number,
                    "success": False,
                    "message": "У билета не назначено место",
                    "status_before": status_before,
                    "status_after": ticket.ticket_status,
                }
            )
            continue

        ticket.ticket_status = "used"

        _create_ticket_history(
            db,
            ticket_id=ticket.id,
            action_type="mark_used",
            old_value=status_before,
            new_value="used",
            comment=payload.comment,
            current_user=current_user,
        )

        results.append(
            {
                "ticket_id": ticket.id,
                "ticket_number": ticket.ticket_number,
                "success": True,
                "message": "Билет отмечен как использованный",
                "status_before": status_before,
                "status_after": "used",
            }
        )

    db.commit()
    return _build_bulk_action_response(results)


@router.get("/{ticket_id}", response_model=TicketAdminRead)
def get_ticket_by_id(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    _ensure_ticket_access(ticket, current_user)
    return _serialize_ticket(ticket)


@router.put("/{ticket_id}", response_model=TicketAdminRead)
def update_ticket(
    ticket_id: int,
    payload: TicketUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
    current_user: User = Depends(get_current_user),
):
    ticket = _get_ticket_or_404(db, ticket_id)
    update_data = payload.model_dump(exclude_unset=True)

    if "seat_number" in update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Для изменения места используйте endpoint /tickets/{ticket_id}/assign-seat",
        )

    if "ticket_status" in update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Для изменения статуса используйте отдельные business endpoints: void, refund, mark-used",
        )

    blocked_fields = {"order_id", "passenger_id", "flight_id", "fare_id", "ticket_number"}
    for field in blocked_fields:
        update_data.pop(field, None)

    if "booking_reference" in update_data:
        new_booking_reference = _normalize_booking_reference(update_data["booking_reference"])
        old_booking_reference = ticket.booking_reference
        if new_booking_reference != old_booking_reference:
            ticket.booking_reference = new_booking_reference
            _create_ticket_history(
                db,
                ticket_id=ticket.id,
                action_type="update_booking_reference",
                old_value=old_booking_reference,
                new_value=new_booking_reference,
                current_user=current_user,
            )

    if "baggage_count" in update_data:
        new_baggage_count = int(update_data["baggage_count"])
        old_baggage_count = ticket.baggage_count
        if new_baggage_count < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Количество багажа не может быть отрицательным",
            )
        if new_baggage_count != old_baggage_count:
            ticket.baggage_count = new_baggage_count
            _create_ticket_history(
                db,
                ticket_id=ticket.id,
                action_type="update_baggage_count",
                old_value=str(old_baggage_count),
                new_value=str(new_baggage_count),
                current_user=current_user,
            )

    db.commit()
    db.refresh(ticket)

    ticket = _get_ticket_or_404(db, ticket_id)
    return _serialize_ticket(ticket)


@router.delete("/{ticket_id}")
def delete_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    db.delete(ticket)
    db.commit()
    return {"message": "Ticket deleted successfully"}

@router.post("/export/csv")
def export_tickets_csv(
    payload: TicketExportRequest,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin", "operator")),
):
    tickets = _get_bulk_tickets(db, payload.ticket_ids)

    if not tickets:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No tickets found for export",
        )

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";")

    writer.writerow(
        [
            "ID",
            "Ticket Number",
            "Order Number",
            "Passenger",
            "Flight Number",
            "Route",
            "Departure IATA",
            "Arrival IATA",
            "Departure Datetime",
            "Arrival Datetime",
            "Seat",
            "Baggage Count",
            "Ticket Status",
            "Booking Reference",
            "Service Class",
            "Airline",
            "Issued At",
        ]
    )

    for ticket in tickets:
        writer.writerow(_ticket_export_row(ticket))

    output.seek(0)
    file_name = f"tickets_export_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.csv"

    return StreamingResponse(
        iter([output.getvalue().encode("utf-8-sig")]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{file_name}"'
        },
    )

@router.post("/export/pdf")
def export_tickets_pdf(
    payload: TicketExportRequest,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin", "operator")),
):
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="PDF export requires reportlab",
        )

    tickets = _get_bulk_tickets(db, payload.ticket_ids)

    if not tickets:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No tickets found for export",
        )

    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    y = height - 40
    pdf.setTitle("Tickets Export")

    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(40, y, "Tickets Export")
    y -= 24

    pdf.setFont("Helvetica", 9)

    for index, ticket in enumerate(tickets, start=1):
        if y < 110:
            pdf.showPage()
            y = height - 40
            pdf.setFont("Helvetica", 9)

        row = _ticket_export_row(ticket)

        pdf.drawString(40, y, f"{index}. Ticket: {row[1]}")
        y -= 14
        pdf.drawString(40, y, f"Order: {row[2]} | Passenger: {row[3]}")
        y -= 14
        pdf.drawString(40, y, f"Flight: {row[4]} | Route: {row[5]}")
        y -= 14
        pdf.drawString(40, y, f"Seat: {row[10]} | Baggage: {row[11]} | Status: {row[12]}")
        y -= 14
        pdf.drawString(40, y, f"Booking Ref: {row[13]} | Class: {row[14]}")
        y -= 14
        pdf.drawString(40, y, f"Departure: {row[8]}")
        y -= 14
        pdf.drawString(40, y, f"Issued At: {row[16]}")
        y -= 22

    pdf.save()
    buffer.seek(0)

    file_name = f"tickets_export_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.pdf"

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{file_name}"'
        },
    )