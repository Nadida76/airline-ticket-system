from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.deps import get_db
from app.core.security import get_current_user, require_roles
from app.models.notification import Notification
from app.models.order import Order
from app.models.user import User

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _is_admin(user: User) -> bool:
    return str(getattr(user, "role", "")).lower() == "admin"


def _is_operator(user: User) -> bool:
    return str(getattr(user, "role", "")).lower() in {"operator", "admin"}


def _require_admin(user: User) -> None:
    if not _is_admin(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав администратора",
        )


def _require_operator(user: User) -> None:
    if not _is_operator(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав оператора",
        )


def _apply_notification_search(query, search: Optional[str]):
    if not search or not search.strip():
        return query

    pattern = f"%{search.strip()}%"
    return query.filter(
        or_(
            Notification.notification_type.ilike(pattern),
            Notification.message_text.ilike(pattern),
            Notification.delivery_status.ilike(pattern),
        )
    )


# IMPORTANT:
# Fixed paths /my, /operator/feed and /admin must be declared BEFORE /{notification_id}.
# Otherwise FastAPI will try to parse "my" or "admin" as notification_id:int.


@router.get("/my")
def get_my_notifications(
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    query = _apply_notification_search(query, search)

    return query.order_by(Notification.sent_date_at.desc()).all()


@router.patch("/my/{notification_id}/read")
def mark_my_notification_as_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
        .first()
    )

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Уведомление не найдено",
        )

    notification.delivery_status = "read"
    if hasattr(notification, "read_date_at"):
        notification.read_date_at = datetime.utcnow()

    db.commit()
    db.refresh(notification)
    return notification


@router.delete("/my/{notification_id}")
def delete_my_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
        .first()
    )

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Уведомление не найдено",
        )

    db.delete(notification)
    db.commit()
    return {"message": "Уведомление удалено"}


@router.get("/operator/feed")
def get_operator_notifications(
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_operator(current_user)

    notifications_query = db.query(Notification)
    notifications_query = _apply_notification_search(notifications_query, search)

    recent_notifications = (
        notifications_query.order_by(Notification.sent_date_at.desc()).limit(20).all()
    )

    recent_orders = (
        db.query(Order)
        .order_by(Order.order_date_created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "recent_orders": recent_orders,
        "recent_notifications": recent_notifications,
    }


@router.get("/admin")
def get_admin_notifications(
    search: str | None = Query(default=None),
    notification_type: str | None = Query(default=None),
    delivery_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    query = (
        db.query(Notification, User)
        .outerjoin(User, Notification.user_id == User.id)
    )

    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            Notification.message_text.ilike(like)
            | Notification.notification_type.ilike(like)
            | Notification.delivery_status.ilike(like)
            | User.username.ilike(like)
            | User.email.ilike(like)
        )

    if notification_type:
        query = query.filter(Notification.notification_type == notification_type)

    if delivery_status:
        query = query.filter(Notification.delivery_status == delivery_status)

    rows = (
        query
        .order_by(Notification.sent_date_at.desc())
        .all()
    )

    result = []

    for notification, user in rows:
        result.append({
            "id": notification.id,
            "user_id": notification.user_id,
            "username": user.username if user else None,
            "email": user.email if user else None,
            "role": user.role if user else None,
            "notification_type": notification.notification_type,
            "message_text": notification.message_text,
            "delivery_status": notification.delivery_status,
            "sent_date_at": notification.sent_date_at,
            "read_date_at": notification.read_date_at,
        })

    return result  


@router.post("/admin", status_code=status.HTTP_201_CREATED)
def create_admin_notification(
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)

    user_id = payload.get("user_id")
    message_text = payload.get("message_text")
    notification_type = payload.get("notification_type", "system")

    if not user_id or not message_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="user_id и message_text обязательны",
        )

    notification = Notification(
        user_id=int(user_id),
        notification_type=notification_type,
        message_text=message_text,
        delivery_status=payload.get("delivery_status", "sent"),
        sent_date_at=datetime.utcnow(),
    )

    db.add(notification)
    db.commit()
    db.refresh(notification)
    return notification


@router.put("/admin/{notification_id}")
def update_admin_notification(
    notification_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)

    notification = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Уведомление не найдено")

    for field in ["notification_type", "message_text", "delivery_status", "read_date_at"]:
        if field in payload:
            setattr(notification, field, payload[field])

    db.commit()
    db.refresh(notification)
    return notification


@router.delete("/admin/{notification_id}")
def delete_admin_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user)

    notification = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Уведомление не найдено")

    db.delete(notification)
    db.commit()
    return {"message": "Уведомление удалено"}


@router.get("/{notification_id}")
def get_notification_by_id(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notification = db.query(Notification).filter(Notification.id == notification_id).first()

    if not notification:
        raise HTTPException(status_code=404, detail="Уведомление не найдено")

    if not _is_admin(current_user) and notification.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Недостаточно прав")

    return notification