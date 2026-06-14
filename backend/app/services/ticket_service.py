from typing import Optional, List
from sqlalchemy.orm import Session
from app.models import Ticket


class TicketService:
    def __init__(self, db: Session):
        self.db = db

    def get_ticket_by_number(self, ticket_number: str) -> Optional[Ticket]:
        return self.db.query(Ticket).filter(Ticket.ticket_number == ticket_number).first()

    def get_tickets_by_order(self, order_id: int) -> List[Ticket]:
        return self.db.query(Ticket).filter(Ticket.order_id == order_id).all()
