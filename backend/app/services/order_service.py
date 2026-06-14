import json
from datetime import datetime, timedelta
from typing import Optional
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models import Fare, Flight, Order, Passenger


class OrderService:
    def __init__(self, db: Session):
        self.db = db

    def create_order(self, user_id: int, flight_id: int, fare_id: int, passengers: list, seats: list | None = None, services: dict | None = None, services_total: float = 0.0) -> Optional[Order]:
        flight = self.db.query(Flight).filter(Flight.id == flight_id).first()
        fare = self.db.query(Fare).filter(Fare.id == fare_id).first()
        if not flight or not fare or fare.flight_id != flight_id:
            return None

        seats = seats or []
        services = services or {}
        passenger_records = []
        for payload in passengers:
            passenger = Passenger(**payload)
            self.db.add(passenger)
            self.db.flush()
            passenger_records.append(passenger)

        if flight.available_seats < len(passenger_records):
            self.db.rollback()
            return None

        total_amount = float(fare.price) * len(passenger_records) + float(services_total or 0)
        order = Order(
            user_id=user_id,
            order_number=f"ORD-{uuid4().hex[:10].upper()}",
            order_status="created",
            total_amount=total_amount,
            currency_code=fare.currency_code,
            payment_deadline=datetime.now() + timedelta(hours=24),
            comment=json.dumps({
                "flight_id": flight_id,
                "fare_id": fare_id,
                "passenger_ids": [p.id for p in passenger_records],
                "seats": seats,
                "services": services,
                "services_total": services_total,
            }, default=str),
        )
        self.db.add(order)
        self.db.commit()
        self.db.refresh(order)
        return order

    def get_order_by_id(self, order_id: int) -> Optional[Order]:
        return self.db.query(Order).filter(Order.id == order_id).first()
