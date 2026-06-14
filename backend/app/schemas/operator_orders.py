from __future__ import annotations

from datetime import datetime
from math import ceil
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


OrderStatusValue = Literal[
    "created",
    "reserved",
    "paid",
    "ticketed",
    "cancelled",
    "refunded",
]

PriorityValue = Literal["normal", "medium", "high", "urgent"]


class OperatorOrderQuery(BaseModel):
    search: Optional[str] = None
    status: Optional[OrderStatusValue] = None
    assigned_to_me: Optional[bool] = None
    assigned_operator_id: Optional[int] = None
    queue: Optional[Literal["all", "today", "urgent", "problem"]] = "all"
    priority: Optional[PriorityValue] = None
    problem_only: Optional[bool] = None
    today_only: Optional[bool] = None
    sort_by: Optional[Literal["created_at", "payment_deadline", "departure_datetime", "amount"]] = "created_at"
    sort_dir: Optional[Literal["asc", "desc"]] = "desc"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class OperatorPassengerShortRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str
    middle_name: Optional[str] = None


class OperatorFlightShortRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    flight_number: Optional[str] = None
    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None
    departure_datetime: Optional[datetime] = None
    arrival_datetime: Optional[datetime] = None


class OperatorOrderListItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: Optional[str] = None
    order_status: str
    total_amount: float
    currency_code: Optional[str] = None
    order_date_created_at: Optional[datetime] = None
    payment_deadline: Optional[datetime] = None

    username: Optional[str] = None
    assigned_operator_id: Optional[int] = None
    assigned_operator_username: Optional[str] = None
    assigned_operator_name: Optional[str] = None

    priority_code: Optional[str] = None
    manual_review_required: bool = False
    manual_review_reason: Optional[str] = None
    cancel_reason_code: Optional[str] = None
    cancel_reason_text: Optional[str] = None

    passengers_count: int = 0
    flight: Optional[OperatorFlightShortRead] = None


class OperatorOrderDetailRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: Optional[str] = None
    order_status: str
    total_amount: float
    currency_code: Optional[str] = None
    order_date_created_at: Optional[datetime] = None
    payment_deadline: Optional[datetime] = None

    username: Optional[str] = None
    assigned_operator_id: Optional[int] = None
    assigned_operator_username: Optional[str] = None
    assigned_operator_name: Optional[str] = None
    assigned_at: Optional[datetime] = None

    priority_code: Optional[str] = None
    manual_review_required: bool = False
    manual_review_reason: Optional[str] = None
    cancel_reason_code: Optional[str] = None
    cancel_reason_text: Optional[str] = None

    flight: Optional[OperatorFlightShortRead] = None
    passengers: list[OperatorPassengerShortRead] = []


class OperatorOrdersPageRead(BaseModel):
    items: list[OperatorOrderListItemRead]
    page: int
    page_size: int
    total: int
    pages: int


class OperatorOrderStatusUpdateRequest(BaseModel):
    new_status: OrderStatusValue
    reason: Optional[str] = None
    comment: Optional[str] = None


class OperatorBulkOrderStatusUpdateRequest(BaseModel):
    order_ids: list[int] = Field(min_length=1)
    new_status: OrderStatusValue
    reason: Optional[str] = None
    comment: Optional[str] = None


class OperatorOrderAssignRequest(BaseModel):
    operator_id: Optional[int] = None
    assign_to_me: bool = False
    unassign: bool = False


class OperatorOrderCommentCreate(BaseModel):
    comment_text: str = Field(min_length=2, max_length=5000)


class OperatorOrderCommentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    operator_id: int
    operator_username: Optional[str] = None
    comment_text: str
    created_at: datetime


class OperatorOrderHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    old_status: Optional[str] = None
    new_status: str
    changed_by_user_id: Optional[int] = None
    changed_by_username: Optional[str] = None
    change_reason: Optional[str] = None
    created_at: datetime


class OperatorManualReviewRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=255)
    comment: Optional[str] = Field(default=None, max_length=5000)


class OperatorRefundRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=255)
    amount: Optional[float] = Field(default=None, gt=0)
    comment: Optional[str] = Field(default=None, max_length=5000)


class OperatorReissueRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=255)
    comment: Optional[str] = Field(default=None, max_length=5000)


class OperatorActionResult(BaseModel):
    success: bool = True
    message: str


def build_orders_page(
    items: list[OperatorOrderListItemRead],
    page: int,
    page_size: int,
    total: int,
) -> OperatorOrdersPageRead:
    return OperatorOrdersPageRead(
        items=items,
        page=page,
        page_size=page_size,
        total=total,
        pages=ceil(total / page_size) if page_size else 1,
    )