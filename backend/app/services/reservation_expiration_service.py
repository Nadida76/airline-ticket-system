from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime

from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.inspection import inspect

from app.models.flight import Flight
from app.models.order import Order
from app.models.passenger import Passenger

try:
    from app.models.notification import Notification
except Exception:
    Notification = None


logger = logging.getLogger(__name__)

def _normalize_notification_type(raw_type: str) -> str:
    mapping = {
        "booking_expired": "system",
        "payment_paid": "system",
        "payment_refunded": "system",
        "payment_deleted": "system",
    }
    return mapping.get(raw_type, "system")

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


def _create_expiration_notification(db: Session, order: Order) -> None:
    if Notification is None:
        return

    try:
        message = (
            f"Ваше бронирование {order.order_number} было автоматически отменено, "
            f"потому что оплата не была выполнена до {order.payment_deadline}."
        )

        notification = Notification(
            user_id=order.user_id,
            notification_type=_normalize_notification_type("booking_expired"),
            message_text=message,
            sent_date_at=datetime.utcnow(),
            read_date_at=None,
            delivery_status="sent",
        )

        db.add(notification)

    except Exception:
        logger.exception("Не удалось создать уведомление для заказа %s", order.id)


def expire_overdue_reservations_once(session_factory: sessionmaker) -> int:
    db: Session = session_factory()
    expired_count = 0

    try:
        now = datetime.utcnow()

        expired_orders = (
            db.query(Order)
            .filter(
                Order.order_status == "reserved",
                Order.payment_deadline.isnot(None),
                Order.payment_deadline <= now,
            )
            .all()
        )

        if not expired_orders:
            return 0

        for order in expired_orders:
            passengers_count = (
                db.query(Passenger)
                .filter(Passenger.order_id == order.id)
                .count()
            )

            flight = db.query(Flight).filter(Flight.id == order.flight_id).first()
            if flight:
                current_available = int(flight.available_seats or 0)
                total_seats = int(flight.total_seats or 0)
                flight.available_seats = min(total_seats, current_available + passengers_count)

            meta = _safe_parse_comment(order.comment)
            meta["reservation_expired_at"] = now.isoformat()
            meta["reservation_cancel_reason"] = "payment_deadline_passed"

            order.order_status = "cancelled"
            order.comment = _safe_dump_comment(meta)

            _create_expiration_notification(db, order)
            expired_count += 1

        db.commit()

        if expired_count:
            logger.info("Автоматически отменено бронирований: %s", expired_count)

        return expired_count

    except Exception:
        db.rollback()
        logger.exception("Ошибка при автоматической отмене просроченных броней")
        return 0
    finally:
        db.close()


async def reservation_expiration_loop(
    session_factory: sessionmaker,
    interval_seconds: int = 60,
) -> None:
    while True:
        try:
            await asyncio.to_thread(expire_overdue_reservations_once, session_factory)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Ошибка в цикле проверки просроченных броней")

        await asyncio.sleep(interval_seconds)