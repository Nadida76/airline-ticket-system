from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session, aliased

from app.models import Airline, Airport, Fare, Flight, Route, ServiceClass

CHECKIN_CLOSE_MINUTES = 60


class FlightService:
    def __init__(self, db: Session):
        self.db = db

    def _base_search_query(self):
        dep_airport = aliased(Airport)
        arr_airport = aliased(Airport)

        # Берём по одному тарифу на рейс: самый дешёвый с положительной ценой
        cheapest_fare_subquery = (
            self.db.query(
                Fare.flight_id.label("flight_id"),
                func.min(Fare.id).label("fare_id"),
            )
            .filter(Fare.price > 0)
            .group_by(Fare.flight_id)
            .subquery()
        )

        query = (
            self.db.query(
                Flight.id,
                Flight.airline_id,
                Flight.route_id,
                Flight.aircraft_id,
                Flight.flight_number,
                Flight.departure_datetime,
                Flight.arrival_datetime,
                Flight.aircraft_type,
                Flight.total_seats,
                Flight.available_seats,
                Flight.flight_status,
                Airline.airline_name.label("airline_name"),
                dep_airport.airport_name.label("departure_airport_name"),
                dep_airport.city.label("departure_city"),
                arr_airport.airport_name.label("arrival_airport_name"),
                arr_airport.city.label("arrival_city"),
                Fare.id.label("fare_id"),
                Fare.price.label("price"),
                Fare.currency_code.label("currency_code"),
                Fare.included_baggage_kg.label("included_baggage_kg"),
                ServiceClass.class_name.label("class_name"),
            )
            .join(Airline, Flight.airline_id == Airline.id)
            .join(Route, Flight.route_id == Route.id)
            .join(dep_airport, Route.departure_airport_id == dep_airport.id)
            .join(arr_airport, Route.arrival_airport_id == arr_airport.id)
            .join(cheapest_fare_subquery, cheapest_fare_subquery.c.flight_id == Flight.id)
            .join(Fare, Fare.id == cheapest_fare_subquery.c.fare_id)
            .outerjoin(ServiceClass, ServiceClass.id == Fare.class_id)
        )

        return query, dep_airport, arr_airport

    def search_flights(
        self,
        departure_city: Optional[str] = None,
        arrival_city: Optional[str] = None,
        departure_date: Optional[date] = None,
        passengers: int = 1,
    ):
        query, dep_airport, arr_airport = self._base_search_query()

        now = datetime.now()
        checkin_deadline = now + timedelta(minutes=CHECKIN_CLOSE_MINUTES)

        # Показываем только реально доступные для покупки/оформления рейсы
        query = query.filter(
            Flight.flight_status.in_(["scheduled", "delayed"]),
            Flight.departure_datetime > checkin_deadline,
            Flight.available_seats >= max(1, int(passengers or 1)),
            Fare.price > 0,
        )

        if departure_city:
            query = query.filter(func.lower(dep_airport.city) == departure_city.strip().lower())

        if arrival_city:
            query = query.filter(func.lower(arr_airport.city) == arrival_city.strip().lower())

        if departure_date:
            query = query.filter(func.date(Flight.departure_datetime) == departure_date)

        return query.order_by(Flight.departure_datetime.asc()).all()

    def get_flight_by_id(self, flight_id: int):
        query, _dep_airport, _arr_airport = self._base_search_query()
        return query.filter(Flight.id == flight_id).first()

    def check_availability(self, flight_id: int, quantity: int = 1) -> dict:
        flight = self.db.query(Flight).filter(Flight.id == flight_id).first()
        if not flight:
            return {"available": False, "reason": "Flight not found"}

        now = datetime.now()
        if flight.flight_status in {"cancelled", "departed", "arrived"}:
            return {
                "available": False,
                "reason": "Flight is not available for booking",
                "requested": quantity,
                "available_seats": flight.available_seats,
            }

        if flight.departure_datetime <= now + timedelta(minutes=CHECKIN_CLOSE_MINUTES):
            return {
                "available": False,
                "reason": "Check-in is closed for this flight",
                "requested": quantity,
                "available_seats": flight.available_seats,
            }

        return {
            "available": flight.available_seats >= quantity,
            "requested": quantity,
            "available_seats": flight.available_seats,
        }