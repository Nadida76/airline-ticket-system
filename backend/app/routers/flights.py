from __future__ import annotations

import re
from datetime import date, datetime, timedelta
import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_roles
from app.deps import get_db
from app.models.aircraft import Aircraft
from app.models.airline import Airline
from app.models.airport import Airport
from app.models.fare import Fare
from app.models.flight import Flight
from app.models.route import Route
from app.schemas.flight import FlightAdminRead, FlightCreate, FlightRead, FlightUpdate
from app.services.flight_service import FlightService
from app.models.order import Order
from app.models.ticket import Ticket

router = APIRouter(prefix="/flights", tags=["flights"])

def _safe_parse_comment(comment: str | None) -> dict:
    if not comment:
        return {}
    try:
        data = json.loads(comment)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _build_seat_map(total_seats: int) -> list[str]:
    letters = ["A", "B", "C", "D", "E", "F"]
    result = []

    total = int(total_seats or 0)
    for i in range(total):
        row = i // len(letters) + 1
        letter = letters[i % len(letters)]
        result.append(f"{row}{letter}")

    return result


def _collect_occupied_seats(db: Session, flight_id: int) -> list[str]:
    seats = set()

    active_orders = (
        db.query(Order)
        .filter(
            Order.flight_id == flight_id,
            Order.order_status.in_(["reserved", "paid", "ticketed"]),
        )
        .all()
    )

    for order in active_orders:
        meta = _safe_parse_comment(order.comment)
        for seat in meta.get("selected_seats", []):
            if seat:
                seats.add(str(seat).upper())

    issued_tickets = (
        db.query(Ticket)
        .filter(Ticket.flight_id == flight_id, Ticket.seat_number.isnot(None))
        .all()
    )

    for ticket in issued_tickets:
        if ticket.seat_number:
            seats.add(str(ticket.seat_number).upper())

    return sorted(seats)

def _serialize_flight(flight: Flight, db: Session) -> FlightAdminRead:
    departure_airport = (
        flight.route.departure_airport
        if flight.route and flight.route.departure_airport
        else None
    )
    arrival_airport = (
        flight.route.arrival_airport
        if flight.route and flight.route.arrival_airport
        else None
    )

    fare = flight.fares[0] if getattr(flight, "fares", None) else None
    service_class = (
        fare.service_class if fare and getattr(fare, "service_class", None) else None
    )

    return FlightAdminRead(
        id=flight.id,
        airline_id=flight.airline_id,
        route_id=flight.route_id,
        aircraft_id=getattr(flight, "aircraft_id", None),
        flight_number=flight.flight_number,
        departure_datetime=flight.departure_datetime,
        arrival_datetime=flight.arrival_datetime,
        aircraft_type=flight.aircraft_type,
        total_seats=flight.total_seats,
        available_seats=flight.available_seats,
        flight_status=flight.flight_status,
        airline_name=flight.airline.airline_name if flight.airline else None,
        departure_airport_name=departure_airport.airport_name if departure_airport else None,
        departure_city=departure_airport.city if departure_airport else None,
        arrival_airport_name=arrival_airport.airport_name if arrival_airport else None,
        arrival_city=arrival_airport.city if arrival_airport else None,
        fare_id=fare.id if fare else None,
        price=float(fare.price) if fare and fare.price is not None else None,
        class_name=service_class.class_name if service_class else None,
        currency_code=fare.currency_code if fare else None,

        seat_map=_build_seat_map(flight.total_seats),
        occupied_seats=_collect_occupied_seats(db, flight.id),
        included_baggage_kg=int(getattr(fare, "included_baggage_kg", 0) or 0),
    )


def _make_airline_prefix(airline: Airline) -> str:
    raw = (
        getattr(airline, "airline_code", None)
        or getattr(airline, "iata_code", None)
        or getattr(airline, "icao_code", None)
        or airline.airline_name
        or "FL"
    )
    normalized = re.sub(r"[^A-Z0-9]", "", str(raw).upper())
    return normalized[:2] or "FL"


def _generate_flight_number(db: Session, airline: Airline, departure_dt: datetime) -> str:
    prefix = _make_airline_prefix(airline)
    date_part = departure_dt.strftime("%d%m")

    day_start = departure_dt.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1)

    counter = (
        db.query(Flight)
        .filter(
            Flight.airline_id == airline.id,
            Flight.departure_datetime >= day_start,
            Flight.departure_datetime < day_end,
        )
        .count()
        + 1
    )

    while True:
        candidate = f"{prefix}{date_part}{counter:02d}"
        exists = db.query(Flight).filter(Flight.flight_number == candidate).first()
        if not exists:
            return candidate
        counter += 1


def _get_route_distance_km(route: Route) -> float | None:
    for attr_name in ("distance_km", "distance", "route_distance_km", "length_km"):
        value = getattr(route, attr_name, None)
        if value is None:
            continue
        try:
            numeric = float(value)
        except (TypeError, ValueError):
            continue
        if numeric > 0:
            return numeric
    return None


def _get_route_duration_minutes(route: Route, aircraft: Aircraft | None) -> int | None:
    for attr_name in ("estimated_duration_minutes", "duration_minutes"):
        value = getattr(route, attr_name, None)
        if value is None:
            continue
        try:
            numeric = int(value)
        except (TypeError, ValueError):
            continue
        if numeric > 0:
            return numeric

    distance_km = _get_route_distance_km(route)
    if not distance_km:
        return None

    speed_kmh = None
    if aircraft is not None:
        for attr_name in ("cruise_speed_kmh", "average_speed_kmh", "speed_kmh"):
            value = getattr(aircraft, attr_name, None)
            if value is None:
                continue
            try:
                numeric = float(value)
            except (TypeError, ValueError):
                continue
            if numeric > 0:
                speed_kmh = numeric
                break

    if speed_kmh is None:
        speed_kmh = 800.0

    taxi_and_buffer_minutes = 35
    pure_flight_minutes = (distance_km / speed_kmh) * 60.0
    return max(30, round(pure_flight_minutes + taxi_and_buffer_minutes))


def _calculate_arrival_datetime(
    route: Route,
    aircraft: Aircraft | None,
    departure_datetime: datetime,
) -> datetime:
    duration_minutes = _get_route_duration_minutes(route, aircraft)
    if not duration_minutes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Для выбранного маршрута нет данных о расстоянии или длительности полёта. "
                "Система не может автоматически рассчитать время прилёта."
            ),
        )

    return departure_datetime + timedelta(minutes=duration_minutes)


def _validate_departure_datetime(departure_datetime: datetime) -> None:
    now = datetime.now()
    if departure_datetime < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Дата и время вылета не могут быть в прошлом",
        )


def _validate_flight_times(
    departure_datetime: datetime,
    arrival_datetime: datetime,
) -> None:
    now = datetime.now()

    if departure_datetime < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Дата и время вылета не могут быть в прошлом",
        )

    if arrival_datetime < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Дата и время прилёта не могут быть в прошлом",
        )

    if arrival_datetime <= departure_datetime:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Дата и время прилёта должны быть позже даты и времени вылета",
        )


def _validate_seats(total_seats: int, available_seats: int) -> None:
    if total_seats <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Общее количество мест должно быть больше 0",
        )

    if available_seats < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Количество свободных мест не может быть отрицательным",
        )

    if available_seats > total_seats:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Количество свободных мест не может быть больше общего количества мест",
        )


@router.get("/", response_model=list[FlightAdminRead])
def get_all_flights(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    query = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Flight.fares).joinedload(Fare.service_class),
            joinedload(Flight.aircraft),
        )
        .order_by(Flight.departure_datetime.desc())
    )

    if search:
        q = f"%{search.strip()}%"
        query = (
            query.join(Airline, Flight.airline_id == Airline.id)
            .join(Route, Flight.route_id == Route.id)
            .join(Airport, Route.departure_airport_id == Airport.id)
            .filter(
                Flight.flight_number.ilike(q)
                | Flight.flight_status.ilike(q)
                | Flight.aircraft_type.ilike(q)
                | Airline.airline_name.ilike(q)
                | Airport.city.ilike(q)
            )
        )

    flights = query.all()
    return [_serialize_flight(flight, db) for flight in flights]


@router.get("/search", response_model=list[FlightRead])
def search_flights(
    departure_city: str | None = Query(None),
    arrival_city: str | None = Query(None),
    departure_date: date | None = Query(None),
    passengers: int = Query(1, ge=1),
    db: Session = Depends(get_db),
):
    service = FlightService(db)
    return service.search_flights(departure_city, arrival_city, departure_date, passengers)


@router.get("/{flight_id}", response_model=FlightRead)
def get_flight(flight_id: int, db: Session = Depends(get_db)):
    flight = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Flight.fares).joinedload(Fare.service_class),
        )
        .filter(Flight.id == flight_id)
        .first()
    )

    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    departure_airport = flight.route.departure_airport if flight.route and flight.route.departure_airport else None
    arrival_airport = flight.route.arrival_airport if flight.route and flight.route.arrival_airport else None

    fare = flight.fares[0] if getattr(flight, "fares", None) else None
    service_class = fare.service_class if fare and getattr(fare, "service_class", None) else None

    return FlightRead(
        id=flight.id,
        airline_id=flight.airline_id,
        route_id=flight.route_id,
        flight_number=flight.flight_number,
        departure_datetime=flight.departure_datetime,
        arrival_datetime=flight.arrival_datetime,
        aircraft_type=flight.aircraft_type,
        total_seats=flight.total_seats,
        available_seats=flight.available_seats,
        flight_status=flight.flight_status,
        airline_name=flight.airline.airline_name if flight.airline else None,
        departure_airport_name=departure_airport.airport_name if departure_airport else None,
        departure_city=departure_airport.city if departure_airport else None,
        arrival_airport_name=arrival_airport.airport_name if arrival_airport else None,
        arrival_city=arrival_airport.city if arrival_airport else None,
        fare_id=fare.id if fare else None,
        price=float(fare.price) if fare and fare.price is not None else None,
        class_name=service_class.class_name if service_class else None,
        currency_code=fare.currency_code if fare else None,
        seat_map=_build_seat_map(flight.total_seats),
        occupied_seats=_collect_occupied_seats(db, flight.id),
        included_baggage_kg=int(getattr(fare, "included_baggage_kg", 0) or 0),
    )


@router.post("/", response_model=FlightAdminRead, status_code=status.HTTP_201_CREATED)
def create_flight(
    payload: FlightCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airline = db.query(Airline).filter(Airline.id == payload.airline_id).first()
    if not airline:
        raise HTTPException(status_code=404, detail="Airline not found")

    route = (
        db.query(Route)
        .options(
            joinedload(Route.departure_airport),
            joinedload(Route.arrival_airport),
        )
        .filter(Route.id == payload.route_id)
        .first()
    )
    if not route:
        raise HTTPException(status_code=404, detail="Route not found")

    aircraft = db.query(Aircraft).filter(Aircraft.id == payload.aircraft_id).first()
    if not aircraft:
        raise HTTPException(status_code=404, detail="Aircraft not found")

    _validate_departure_datetime(payload.departure_datetime)

    total_seats = aircraft.seats_count
    available_seats = (
        payload.available_seats
        if payload.available_seats is not None
        else aircraft.seats_count
    )

    arrival_datetime = _calculate_arrival_datetime(
        route=route,
        aircraft=aircraft,
        departure_datetime=payload.departure_datetime,
    )

    _validate_flight_times(payload.departure_datetime, arrival_datetime)
    _validate_seats(total_seats, available_seats)

    generated_flight_number = _generate_flight_number(
        db,
        airline,
        payload.departure_datetime,
    )

    flight = Flight(
        airline_id=payload.airline_id,
        route_id=payload.route_id,
        aircraft_id=payload.aircraft_id,
        flight_number=generated_flight_number,
        departure_datetime=payload.departure_datetime,
        arrival_datetime=arrival_datetime,
        aircraft_type=aircraft.aircraft_name,
        total_seats=total_seats,
        available_seats=available_seats,
        flight_status=payload.flight_status.value
        if hasattr(payload.flight_status, "value")
        else payload.flight_status,
    )

    db.add(flight)
    db.commit()
    db.refresh(flight)

    flight = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Flight.fares).joinedload(Fare.service_class),
            joinedload(Flight.aircraft),
        )
        .filter(Flight.id == flight.id)
        .first()
    )

    return _serialize_flight(flight, db)


@router.put("/{flight_id}", response_model=FlightAdminRead)
def update_flight(
    flight_id: int,
    payload: FlightUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    flight = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Flight.fares).joinedload(Fare.service_class),
            joinedload(Flight.aircraft),
        )
        .filter(Flight.id == flight_id)
        .first()
    )

    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    update_data = payload.model_dump(exclude_unset=True)

    if "airline_id" in update_data:
        airline = db.query(Airline).filter(Airline.id == update_data["airline_id"]).first()
        if not airline:
            raise HTTPException(status_code=404, detail="Airline not found")

    route = flight.route
    if "route_id" in update_data:
        route = (
            db.query(Route)
            .options(
                joinedload(Route.departure_airport),
                joinedload(Route.arrival_airport),
            )
            .filter(Route.id == update_data["route_id"])
            .first()
        )
        if not route:
            raise HTTPException(status_code=404, detail="Route not found")

    aircraft = flight.aircraft
    if "aircraft_id" in update_data:
        aircraft = db.query(Aircraft).filter(Aircraft.id == update_data["aircraft_id"]).first()
        if not aircraft:
            raise HTTPException(status_code=404, detail="Aircraft not found")
        update_data["aircraft_type"] = aircraft.aircraft_name
        update_data["total_seats"] = aircraft.seats_count

    if "flight_status" in update_data:
        status_value = (
            update_data["flight_status"].value
            if hasattr(update_data["flight_status"], "value")
            else update_data["flight_status"]
        )
        allowed_statuses = {
            "scheduled",
            "boarding",
            "departed",
            "arrived",
            "cancelled",
            "delayed",
        }
        if status_value not in allowed_statuses:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid flight_status",
            )
        update_data["flight_status"] = status_value

    departure_datetime = update_data.get("departure_datetime", flight.departure_datetime)

    if departure_datetime < datetime.now():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Дата и время вылета не могут быть в прошлом",
        )

    if aircraft is None and getattr(flight, "aircraft_id", None):
        aircraft = db.query(Aircraft).filter(Aircraft.id == flight.aircraft_id).first()

    if route is None:
        route = (
            db.query(Route)
            .options(
                joinedload(Route.departure_airport),
                joinedload(Route.arrival_airport),
            )
            .filter(Route.id == flight.route_id)
            .first()
        )

    recalculated_arrival = _calculate_arrival_datetime(
        route=route,
        aircraft=aircraft,
        departure_datetime=departure_datetime,
    )
    update_data["arrival_datetime"] = recalculated_arrival

    total_seats = update_data.get("total_seats", flight.total_seats)
    available_seats = update_data.get("available_seats", flight.available_seats)

    _validate_flight_times(departure_datetime, recalculated_arrival)
    _validate_seats(total_seats, available_seats)

    for field, value in update_data.items():
        setattr(flight, field, value)

    db.commit()
    db.refresh(flight)

    flight = (
        db.query(Flight)
        .options(
            joinedload(Flight.airline),
            joinedload(Flight.route).joinedload(Route.departure_airport),
            joinedload(Flight.route).joinedload(Route.arrival_airport),
            joinedload(Flight.fares).joinedload(Fare.service_class),
            joinedload(Flight.aircraft),
        )
        .filter(Flight.id == flight_id)
        .first()
    )

    return _serialize_flight(flight, db)


@router.delete("/{flight_id}")
def delete_flight(
    flight_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    flight = db.query(Flight).filter(Flight.id == flight_id).first()

    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    db.delete(flight)
    db.commit()

    return {"message": "Flight deleted successfully"}


@router.get("/{flight_id}/availability")
def check_flight_availability(
    flight_id: int,
    quantity: int = Query(1, ge=1),
    db: Session = Depends(get_db),
):
    service = FlightService(db)
    result = service.check_availability(flight_id, quantity)
    if result.get("reason") == "Flight not found":
        raise HTTPException(status_code=404, detail="Flight not found")
    return result