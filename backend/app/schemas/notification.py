from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel
from app.schemas.common import ORMBaseModel


class NotificationType(str, Enum):
    system = "system"
    email = "email"
    sms = "sms"
    payment = "payment"
    ticket = "ticket"
    booking_expired = "booking_expired"


class DeliveryStatus(str, Enum):
    queued = "queued"
    sent = "sent"
    delivered = "delivered"
    read = "read"
    failed = "failed"


class NotificationCreate(BaseModel):
    user_id: int
    notification_type: NotificationType = NotificationType.system
    message_text: str


class NotificationUpdate(BaseModel):
    notification_type: Optional[NotificationType] = None
    message_text: Optional[str] = None
    read_date_at: Optional[datetime] = None
    delivery_status: Optional[DeliveryStatus] = None


class NotificationRead(ORMBaseModel):
    id: int
    user_id: int
    notification_type: str
    message_text: str
    sent_date_at: datetime
    read_date_at: Optional[datetime] = None
    delivery_status: str


class NotificationAdminRead(NotificationRead):
    username: Optional[str] = None