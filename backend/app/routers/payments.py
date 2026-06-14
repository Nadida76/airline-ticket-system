from __future__ import annotations

import json
from datetime import datetime
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.inspection import inspect
from sqlalchemy.orm import Session, joinedload

from app.core.security import ensure_owner_or_staff, get_current_user, is_staff, require_roles
from app.deps import get_db
from app.models.order import Order
from app.models.passenger import Passenger
from app.models.payment import Payment
from app.models.flight import Flight
from app.models.user import User
from app.services.ticket_issuance_service import issue_tickets_for_paid_order

try:
    from app.models.notification import Notification
except Exception:
    Notification = None

from app.schemas.payment import PaymentCreate, PaymentRead, PaymentUpdate

router = APIRouter(prefix="/payments", tags=["payments"])


def _safe_parse_comment(comment: str | None) -> dict:
    if not comment:
        return {}
    try:
        parsed = json.loads(comment)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _safe_dump_comment(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False)


def _notification_columns():
    if Notification is None:
        return set()
    return {column.key for column in inspect(Notification).columns}

def _normalize_notification_type(raw_type: str) -> str:
    mapping = {
        "booking_expired": "system",
        "payment_paid": "system",
        "payment_refunded": "system",
        "payment_deleted": "system",
    }
    return mapping.get(raw_type, "system")


def _create_notification(
    db: Session,
    *,
    user_id: int,
    title: str,
    message: str,
    notification_type: str,
    order_id: int | None = None,
) -> None:
    if Notification is None:
        return

    notification = Notification(
        user_id=user_id,
        notification_type=_normalize_notification_type(notification_type),
        message_text=message,
        sent_date_at=datetime.utcnow(),
        read_date_at=None,
        delivery_status="sent",
    )
    db.add(notification)


def _release_order_seats_if_needed(db: Session, order: Order) -> None:
    flight = db.query(Flight).filter(Flight.id == order.flight_id).first()
    if not flight:
        return

    passengers_count = (
        db.query(Passenger)
        .filter(Passenger.order_id == order.id)
        .count()
    )

    if passengers_count <= 0:
        return

    current_available = int(flight.available_seats or 0)
    total_seats = int(flight.total_seats or 0)
    flight.available_seats = min(total_seats, current_available + passengers_count)


def _serialize_payment(payment: Payment) -> PaymentRead:
    return PaymentRead(
        id=payment.id,
        order_id=payment.order_id,
        payment_method=payment.payment_method,
        amount=float(payment.amount),
        currency_code=payment.currency_code,
        transaction_id=payment.transaction_id,
        payment_status=payment.payment_status,
        payment_date_at=payment.payment_date_at,
        provider_name=payment.provider_name,
    )


def _get_payment_or_404(db: Session, payment_id: int) -> Payment:
    payment = (
        db.query(Payment)
        .options(joinedload(Payment.order))
        .filter(Payment.id == payment_id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    return payment


@router.get("", response_model=list[PaymentRead])
def get_all_payments(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Payment).options(joinedload(Payment.order)).order_by(Payment.id.desc())

    if not is_staff(current_user):
        query = query.join(Order, Payment.order_id == Order.id).filter(Order.user_id == current_user.id)

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            Payment.payment_method.ilike(q)
            | Payment.payment_status.ilike(q)
            | Payment.currency_code.ilike(q)
            | Payment.transaction_id.ilike(q)
            | Payment.provider_name.ilike(q)
        )

    return [_serialize_payment(item) for item in query.all()]


@router.get("/{payment_id}", response_model=PaymentRead)
def get_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payment = _get_payment_or_404(db, payment_id)

    if payment.order:
        ensure_owner_or_staff(payment.order.user_id, current_user, "Payment")

    return _serialize_payment(payment)


@router.post("", response_model=PaymentRead, status_code=status.HTTP_201_CREATED)
def create_payment(
    payload: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = (
        db.query(Order)
        .options(
            joinedload(Order.passengers),
            joinedload(Order.tickets),
            joinedload(Order.payments),
        )
        .filter(Order.id == payload.order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    ensure_owner_or_staff(order.user_id, current_user, "Order")

    if order.order_status in {"cancelled", "refunded"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя создать платёж для отменённого или возвращённого заказа",
        )

    payment_status = getattr(payload, "payment_status", None) or "paid"
    payment_date_at = getattr(payload, "payment_date_at", None)

    payment = Payment(
        order_id=payload.order_id,
        payment_method=payload.payment_method,
        amount=payload.amount,
        currency_code=payload.currency_code,
        transaction_id=payload.transaction_id or uuid4().hex[:16].upper(),
        payment_status=payment_status,
        payment_date_at=payment_date_at or datetime.utcnow(),
        provider_name=getattr(payload, "provider_name", None),
    )

    db.add(payment)
    db.flush()

    new_payment_status = str(payment.payment_status or "").lower()

    if new_payment_status == "paid":
        if order.order_status in {"created", "reserved", "paid"}:
            order.order_status = "paid"

        meta = _safe_parse_comment(order.comment)
        meta["paid_at"] = (
            payment.payment_date_at.isoformat()
            if payment.payment_date_at
            else datetime.utcnow().isoformat()
        )
        meta["payment_status"] = "paid"
        meta["payment_id"] = payment.id
        meta["payment_method"] = payment.payment_method
        meta["transaction_id"] = payment.transaction_id
        order.comment = _safe_dump_comment(meta)

        issue_tickets_for_paid_order(db, order.id)

        _create_notification(
            db,
            user_id=order.user_id,
            title="Оплата подтверждена",
            message=f"Оплата по заказу {order.order_number} успешно подтверждена.",
            notification_type="payment_paid",
            order_id=order.id,
        )

    db.commit()
    db.refresh(payment)

    return _serialize_payment(payment)


@router.put("/{payment_id}", response_model=PaymentRead)
def update_payment(
    payment_id: int,
    payload: PaymentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    payment = _get_payment_or_404(db, payment_id)
    order = (
        db.query(Order)
        .options(
            joinedload(Order.passengers),
            joinedload(Order.tickets),
            joinedload(Order.payments),
        )
        .filter(Order.id == payment.order_id)
        .first()
    )

    if order:
        ensure_owner_or_staff(order.user_id, current_user, "Order")

    previous_payment_status = str(payment.payment_status or "").lower()
    update_data = payload.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        setattr(payment, field, value)

    new_payment_status = str(payment.payment_status or "").lower()

    if new_payment_status == "paid":
        if payment.payment_date_at is None:
            payment.payment_date_at = datetime.utcnow()

        if order and previous_payment_status != "paid":
            if order.order_status in {"created", "reserved", "paid"}:
                order.order_status = "paid"

            meta = _safe_parse_comment(order.comment)
            meta["paid_at"] = (
                payment.payment_date_at.isoformat()
                if payment.payment_date_at
                else datetime.utcnow().isoformat()
            )
            meta["payment_status"] = "paid"
            meta["payment_id"] = payment.id
            meta["payment_method"] = payment.payment_method
            meta["transaction_id"] = payment.transaction_id
            order.comment = _safe_dump_comment(meta)

            issue_tickets_for_paid_order(db, order.id)

            _create_notification(
                db,
                user_id=order.user_id,
                title="Оплата подтверждена",
                message=f"Оплата по заказу {order.order_number} успешно подтверждена.",
                notification_type="payment_paid",
                order_id=order.id,
            )

    elif new_payment_status in {"failed", "cancelled"}:
        if order:
            meta = _safe_parse_comment(order.comment)
            meta["payment_status"] = new_payment_status
            meta["payment_id"] = payment.id
            order.comment = _safe_dump_comment(meta)

    elif new_payment_status == "refunded":
        if order and order.order_status in {"paid", "ticketed"}:
            order.order_status = "refunded"
            _release_order_seats_if_needed(db, order)

            meta = _safe_parse_comment(order.comment)
            meta["payment_status"] = "refunded"
            meta["refunded_at"] = datetime.utcnow().isoformat()
            meta["payment_id"] = payment.id
            order.comment = _safe_dump_comment(meta)

            _create_notification(
                db,
                user_id=order.user_id,
                title="Выполнен возврат",
                message=f"По заказу {order.order_number} выполнен возврат оплаты.",
                notification_type="payment_refunded",
                order_id=order.id,
            )

    db.commit()
    db.refresh(payment)

    return _serialize_payment(payment)


@router.delete("/{payment_id}")
def delete_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    payment = _get_payment_or_404(db, payment_id)
    order = payment.order

    if order and str(payment.payment_status or "").lower() == "paid":
        if order.order_status in {"paid", "ticketed"}:
            order.order_status = "cancelled"
            _release_order_seats_if_needed(db, order)

            meta = _safe_parse_comment(order.comment)
            meta["payment_deleted_at"] = datetime.utcnow().isoformat()
            meta["payment_status"] = "deleted"
            order.comment = _safe_dump_comment(meta)

            _create_notification(
                db,
                user_id=order.user_id,
                title="Оплата удалена",
                message=f"Платёж по заказу {order.order_number} был удалён администратором.",
                notification_type="payment_deleted",
                order_id=order.id,
            )

    db.delete(payment)
    db.commit()

    return {"message": "Payment deleted successfully"}