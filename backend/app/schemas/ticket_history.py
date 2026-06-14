from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from app.schemas.common import ORMBaseModel


class TicketHistoryRead(ORMBaseModel):
    id: int
    ticket_id: int
    action_type: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    reason: Optional[str] = None
    comment: Optional[str] = None
    performed_by_user_id: Optional[int] = None
    performed_by_username: Optional[str] = None
    performed_at: datetime


class TicketHistoryListResponse(BaseModel):
    items: list[TicketHistoryRead]
    total: int
    page: int
    page_size: int
    pages: int