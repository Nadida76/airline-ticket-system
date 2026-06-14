import json
from datetime import datetime
from typing import Optional
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models import Flight, Notification, Order, Payment, Ticket
from app.schemas.payment import PaymentMethod, PaymentStatus


class PaymentService:
    def __init__(self, db: Session):
        self.db = db

    def create_payment(self, order_id: int, payment_method: PaymentMethod, amount: float, currency_code: str = "XOF") -> Optional[Payment]:
        order = self.db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return None

        normalized_method = payment_method.value
        if normalized_method == "bank_card":
            normalized_method = "card"
        elif normalized_method == "iata_pay":
            normalized_method = "mobile_money"

        payment = Payment(
            order_id=order_id,
            payment_method=normalized_method,
            amount=amount,
            currency_code=currency_code,
            payment_status=PaymentStatus.pending.value,
        )
        self.db.add(payment)
        self.db.commit()
        self.db.refresh(payment)
        return payment

    def update_payment_status(self, payment_id: int, status: PaymentStatus, transaction_id: Optional[str] = None, provider_response: Optional[str] = None) -> Optional[Payment]:
        payment = self.db.query(Payment).filter(Payment.id == payment_id).first()
        if not payment:
            return None
        payment.payment_status = status.value
        if transaction_id:
            payment.transaction_id = transaction_id
        if provider_response:
            payment.provider_response = provider_response
        if status == PaymentStatus.paid:
            payment.payment_date_at = datetime.now()
        self.db.commit()
        self.db.refresh(payment)
        return payment

    def process_payment(self, payment_id: int) -> dict:
        payment = self.db.query(Payment).filter(Payment.id == payment_id).first()
        if not payment:
            return {"success": False, "error": "Payment not found"}

        order = self.db.query(Order).filter(Order.id == payment.order_id).first()
        if not order:
            return {"success": False, "error": "Order not found"}

        try:
            payload = json.loads(order.comment) if order.comment else {}
        except json.JSONDecodeError:
            payload = {}

        flight_id = payload.get("flight_id")
        fare_id = payload.get("fare_id")
        passenger_ids = payload.get("passenger_ids", [])
        seats = payload.get("seats", [])
        seat_map = {}
        for idx, item in enumerate(seats):
            pid = item.get("passenger_id")
            if pid is None and idx < len(passenger_ids):
                pid = passenger_ids[idx]
            if pid is not None:
                seat_map[int(pid)] = item.get("seat")

        flight = self.db.query(Flight).filter(Flight.id == flight_id).first()
        if not flight:
            return {"success": False, "error": "Flight not found"}
        if flight.available_seats < len(passenger_ids):
            return {"success": False, "error": "Not enough seats available"}

        transaction_id = f"TXN-{uuid4().hex[:12].upper()}"
        updated_payment = self.update_payment_status(payment_id, PaymentStatus.paid, transaction_id=transaction_id, provider_response="Payment successful")
        if not updated_payment:
            return {"success": False, "error": "Failed to update payment"}

        existing = self.db.query(Ticket).filter(Ticket.order_id == order.id).count()
        if existing == 0:
            for passenger_id in passenger_ids:
                ticket = Ticket(
                    order_id=order.id,
                    passenger_id=passenger_id,
                    flight_id=flight_id,
                    fare_id=fare_id,
                    ticket_number=f"TKT-{uuid4().hex[:12].upper()}",
                    booking_reference=order.order_number,
                    seat_number=seat_map.get(int(passenger_id)),
                    ticket_status="issued",
                )
                self.db.add(ticket)
            flight.available_seats -= len(passenger_ids)

        order.order_status = "ticketed"
        self.db.add(Notification(
            user_id=order.user_id,
            notification_type="payment",
            message_text=f"Оплата по заказу {order.order_number} успешно выполнена, билеты оформлены.",
            delivery_status="sent",
        ))
        self.db.commit()
        return {
            "success": True,
            "payment_id": payment.id,
            "order_id": order.id,
            "transaction_id": transaction_id,
            "message": "Payment confirmed and tickets issued",
        }
