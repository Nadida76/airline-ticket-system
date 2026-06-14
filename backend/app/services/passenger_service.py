from typing import Optional
from sqlalchemy.orm import Session
from app.models import Passenger


class PassengerService:
    def __init__(self, db: Session):
        self.db = db

    def create_passenger(self, **data) -> Passenger:
        passenger = Passenger(**data)
        self.db.add(passenger)
        self.db.commit()
        self.db.refresh(passenger)
        return passenger

    def get_passenger_by_id(self, passenger_id: int) -> Optional[Passenger]:
        return self.db.query(Passenger).filter(Passenger.id == passenger_id).first()
