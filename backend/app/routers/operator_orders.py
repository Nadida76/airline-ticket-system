from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.deps import get_db
from app.routers.auth import get_current_user
from app.models.order import Order
from app.models.order_comment import OrderComment
from app.models.order_status_history import OrderStatusHistory
from app.models.user import User
from app.schemas.operator_orders import (
    OperatorActionResult,
    OperatorBulkOrderStatusUpdateRequest,
    OperatorOrderAssignRequest,
    OperatorOrderCommentCreate,
    OperatorOrderCommentRead,
    OperatorOrderDetailRead,
    OperatorOrderHistoryRead,
    OperatorOrderListItemRead,
    OperatorOrdersPageRead,
    OperatorManualReviewRequest,
    OperatorRefundRequest,
    OperatorReissueRequest,
    OperatorOrderStatusUpdateRequest,
    build_orders_page,
)

router = APIRouter(prefix="/operator/orders", tags=["operator-orders"])


ALLOWED_OPERATOR_ROLES = {"operator", "admin"}
ORDER_STATUSES = {"created", "reserved", "paid", "ticketed", "cancelled", "refunded"}


def require_operator_or_admin(
    current_user: User = Depends(get_current_user),
) -> User:
    if getattr(current_user, "role", None) not in ALLOWED_OPERATOR_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Недостаточно прав для выполнения операции.",
        )
    return current_user


def serialize_order_list_item(order: Order) -> OperatorOrderListItemRead:
    flight = order.flight
    assigned_operator = getattr(order, "assigned_operator", None)
    user = getattr(order, "user", None)
    passengers = getattr(order, "passengers", []) or []

    return OperatorOrderListItemRead(
        id=order.id,
        order_number=order.order_number,
        order_status=order.order_status,
        total_amount=float(order.total_amount or 0),
        currency_code=order.currency_code,
        order_date_created_at=order.order_date_created_at,
        payment_deadline=order.payment_deadline,
        username=getattr(user, "username", None),
        assigned_operator_id=getattr(order, "assigned_operator_id", None),
        assigned_operator_username=getattr(assigned_operator, "username", None),
        assigned_operator_name=getattr(assigned_operator, "username", None),
        priority_code=getattr(order, "priority_code", None),
        manual_review_required=bool(getattr(order, "manual_review_required", False)),
        manual_review_reason=getattr(order, "manual_review_reason", None),
        cancel_reason_code=getattr(order, "cancel_reason_code", None),
        cancel_reason_text=getattr(order, "cancel_reason_text", None),
        passengers_count=len(passengers),
        flight=flight,
    )


def serialize_order_detail(order: Order) -> OperatorOrderDetailRead:
    flight = order.flight
    assigned_operator = getattr(order, "assigned_operator", None)
    user = getattr(order, "user", None)
    passengers = getattr(order, "passengers", []) or []

    return OperatorOrderDetailRead(
        id=order.id,
        order_number=order.order_number,
        order_status=order.order_status,
        total_amount=float(order.total_amount or 0),
        currency_code=order.currency_code,
        order_date_created_at=order.order_date_created_at,
        payment_deadline=order.payment_deadline,
        username=getattr(user, "username", None),
        assigned_operator_id=getattr(order, "assigned_operator_id", None),
        assigned_operator_username=getattr(assigned_operator, "username", None),
        assigned_operator_name=getattr(assigned_operator, "username", None),
        assigned_at=getattr(order, "assigned_at", None),
        priority_code=getattr(order, "priority_code", None),
        manual_review_required=bool(getattr(order, "manual_review_required", False)),
        manual_review_reason=getattr(order, "manual_review_reason", None),
        cancel_reason_code=getattr(order, "cancel_reason_code", None),
        cancel_reason_text=getattr(order, "cancel_reason_text", None),
        flight=flight,
        passengers=passengers,
    )


def add_status_history(
    db: Session,
    order: Order,
    old_status: Optional[str],
    new_status: str,
    changed_by_user_id: Optional[int],
    reason: Optional[str],
) -> None:
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            old_status=old_status,
            new_status=new_status,
            changed_by_user_id=changed_by_user_id,
            change_reason=reason,
            created_at=datetime.utcnow(),
        )
    )


def add_order_comment(
    db: Session,
    order_id: int,
    operator_id: int,
    comment_text: str,
) -> OrderComment:
    row = OrderComment(
        order_id=order_id,
        operator_id=operator_id,
        comment_text=comment_text,
        created_at=datetime.utcnow(),
    )
    db.add(row)
    return row


def get_order_or_404(db: Session, order_id: int) -> Order:
    order = (
        db.query(Order)
        .options(
            joinedload(Order.user),
            joinedload(Order.flight),
            joinedload(Order.passengers),
            joinedload(Order.assigned_operator),
        )
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заказ не найден.",
        )
    return order


@router.get("", response_model=OperatorOrdersPageRead)
def list_operator_orders(
    search: Optional[str] = Query(default=None),
    status_value: Optional[str] = Query(default=None, alias="status"),
    assigned_to_me: Optional[bool] = Query(default=None),
    assigned_operator_id: Optional[int] = Query(default=None),
    queue: Optional[str] = Query(default="all"),
    priority: Optional[str] = Query(default=None),
    problem_only: Optional[bool] = Query(default=None),
    today_only: Optional[bool] = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorOrdersPageRead:
    query = (
        db.query(Order)
        .options(
            joinedload(Order.user),
            joinedload(Order.flight),
            joinedload(Order.passengers),
            joinedload(Order.assigned_operator),
        )
    )

    if status_value:
        query = query.filter(Order.order_status == status_value)

    if assigned_to_me:
        query = query.filter(Order.assigned_operator_id == current_user.id)

    if assigned_operator_id:
        query = query.filter(Order.assigned_operator_id == assigned_operator_id)

    if priority:
        query = query.filter(Order.priority_code == priority)

    if problem_only:
        query = query.filter(
            or_(
                Order.manual_review_required.is_(True),
                and_overdue_payment_condition(),
            )
        )

    if search:
        search_like = f"%{search.strip()}%"
        query = query.outerjoin(Order.user).outerjoin(Order.flight).filter(
            or_(
                Order.order_number.ilike(search_like),
                User.username.ilike(search_like),
                User.email.ilike(search_like),
                func.cast(Order.id, db.bind.dialect.statement_compiler(db.bind.dialect, None).sql_compiler.__class__).ilike(search_like)  # fallback awkward, see note below
            )
        )

    # safer search extensions if your Flight model has these fields
    if search:
        search_like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Order.order_number.ilike(search_like),
                User.username.ilike(search_like),
                User.email.ilike(search_like),
                Order.currency_code.ilike(search_like),
            )
        )

    now = datetime.utcnow()

    if queue == "today" or today_only:
        query = query.filter(func.date(Order.departure_datetime) == now.date())

    if queue == "urgent":
        query = query.filter(
            or_(
                Order.priority_code.in_(["high", "urgent"]),
                Order.manual_review_required.is_(True),
            )
        )

    if queue == "problem":
        query = query.filter(
            or_(
                Order.manual_review_required.is_(True),
                and_overdue_payment_condition(),
            )
        )

    if sort_by == "payment_deadline":
        order_column = Order.payment_deadline
    elif sort_by == "departure_datetime":
        order_column = Order.departure_datetime
    elif sort_by == "amount":
        order_column = Order.total_amount
    else:
        order_column = Order.order_date_created_at

    if sort_dir == "asc":
        query = query.order_by(order_column.asc(), Order.id.asc())
    else:
        query = query.order_by(order_column.desc(), Order.id.desc())

    total = query.count()
    items = (
        query.offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    serialized = [serialize_order_list_item(item) for item in items]
    return build_orders_page(
        items=serialized,
        page=page,
        page_size=page_size,
        total=total,
    )


def and_overdue_payment_condition():
    now = datetime.utcnow()
    return (
        (Order.payment_deadline.is_not(None))
        & (Order.payment_deadline < now)
        & (Order.order_status.in_(["created", "reserved"]))
    )


@router.get("/stats", response_model=dict)
def get_operator_order_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> dict:
    total_orders = db.query(func.count(Order.id)).scalar() or 0
    waiting_payment = (
        db.query(func.count(Order.id))
        .filter(Order.order_status.in_(["created", "reserved"]))
        .scalar()
        or 0
    )
    paid_orders = (
        db.query(func.count(Order.id))
        .filter(Order.order_status == "paid")
        .scalar()
        or 0
    )
    ticketed_orders = (
        db.query(func.count(Order.id))
        .filter(Order.order_status == "ticketed")
        .scalar()
        or 0
    )
    cancelled_orders = (
        db.query(func.count(Order.id))
        .filter(Order.order_status == "cancelled")
        .scalar()
        or 0
    )

    return {
        "total_orders": total_orders,
        "pending_orders": waiting_payment,
        "paid_orders": paid_orders,
        "ticketed_orders": ticketed_orders,
        "cancelled_orders": cancelled_orders,
    }


@router.get("/{order_id}", response_model=OperatorOrderDetailRead)
def get_operator_order_detail(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorOrderDetailRead:
    order = get_order_or_404(db, order_id)
    return serialize_order_detail(order)


@router.patch("/{order_id}/status", response_model=OperatorActionResult)
def patch_operator_order_status(
    order_id: int,
    payload: OperatorOrderStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)
    old_status = order.order_status
    new_status = payload.new_status

    if new_status not in ORDER_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недопустимый статус заказа.",
        )

    if new_status == "ticketed" and old_status != "paid":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Выпуск билета возможен только для оплаченного заказа.",
        )

    if new_status == "refunded" and old_status not in {"paid", "ticketed"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Возврат возможен только для оплаченного или выпущенного заказа.",
        )

    if new_status == "cancelled":
        order.cancel_reason_code = payload.reason or "operator_cancelled"
        order.cancel_reason_text = payload.comment or payload.reason

    order.order_status = new_status

    if new_status in {"created", "reserved"}:
        order.priority_code = "medium"
    elif new_status == "paid":
        order.priority_code = "high"
    elif new_status == "ticketed":
        order.priority_code = "normal"

    add_status_history(
        db=db,
        order=order,
        old_status=old_status,
        new_status=new_status,
        changed_by_user_id=current_user.id,
        reason=payload.reason or payload.comment,
    )

    if payload.comment:
        add_order_comment(
            db=db,
            order_id=order.id,
            operator_id=current_user.id,
            comment_text=payload.comment,
        )

    db.commit()
    return OperatorActionResult(message="Статус заказа обновлён.")


@router.patch("/bulk-status", response_model=OperatorActionResult)
def patch_bulk_operator_order_status(
    payload: OperatorBulkOrderStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    orders = (
        db.query(Order)
        .filter(Order.id.in_(payload.order_ids))
        .all()
    )

    if not orders:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Заказы не найдены.",
        )

    for order in orders:
        old_status = order.order_status
        new_status = payload.new_status

        if new_status == "ticketed" and old_status != "paid":
            continue

        if new_status == "refunded" and old_status not in {"paid", "ticketed"}:
            continue

        if new_status == "cancelled":
            order.cancel_reason_code = payload.reason or "operator_cancelled"
            order.cancel_reason_text = payload.comment or payload.reason

        order.order_status = new_status

        add_status_history(
            db=db,
            order=order,
            old_status=old_status,
            new_status=new_status,
            changed_by_user_id=current_user.id,
            reason=payload.reason or payload.comment,
        )

        if payload.comment:
            add_order_comment(
                db=db,
                order_id=order.id,
                operator_id=current_user.id,
                comment_text=payload.comment,
            )

    db.commit()
    return OperatorActionResult(message="Статусы выбранных заказов обновлены.")


@router.delete("/{order_id}", response_model=OperatorActionResult)
def delete_operator_order_route(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)
    db.delete(order)
    db.commit()
    return OperatorActionResult(message="Заказ удалён из системы.")


@router.delete("/bulk-delete", response_model=OperatorActionResult)
def delete_bulk_operator_orders(
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order_ids = payload.get("order_ids", [])
    if not order_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не переданы order_ids.",
        )

    orders = db.query(Order).filter(Order.id.in_(order_ids)).all()
    for order in orders:
        db.delete(order)

    db.commit()
    return OperatorActionResult(message="Выбранные заказы удалены.")


@router.patch("/{order_id}/assign", response_model=OperatorActionResult)
def assign_operator_to_order_route(
    order_id: int,
    payload: OperatorOrderAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)

    if payload.unassign:
        order.assigned_operator_id = None
        order.assigned_at = None
        db.commit()
        return OperatorActionResult(message="Назначение оператора снято.")

    operator_id = payload.operator_id
    if payload.assign_to_me:
        operator_id = current_user.id

    if operator_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Не указан оператор для назначения.",
        )

    operator = db.query(User).filter(User.id == operator_id).first()
    if not operator:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Оператор не найден.",
        )

    order.assigned_operator_id = operator.id
    order.assigned_at = datetime.utcnow()
    db.commit()

    return OperatorActionResult(message="Оператор назначен на заказ.")


@router.get("/{order_id}/history", response_model=list[OperatorOrderHistoryRead])
def get_operator_order_history(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> list[OperatorOrderHistoryRead]:
    get_order_or_404(db, order_id)

    rows = (
        db.query(OrderStatusHistory)
        .options(joinedload(OrderStatusHistory.changed_by))
        .filter(OrderStatusHistory.order_id == order_id)
        .order_by(OrderStatusHistory.created_at.desc(), OrderStatusHistory.id.desc())
        .all()
    )

    return [
        OperatorOrderHistoryRead(
            id=row.id,
            order_id=row.order_id,
            old_status=row.old_status,
            new_status=row.new_status,
            changed_by_user_id=row.changed_by_user_id,
            changed_by_username=getattr(row.changed_by, "username", None),
            change_reason=row.change_reason,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get("/{order_id}/comments", response_model=list[OperatorOrderCommentRead])
def get_operator_order_comments(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> list[OperatorOrderCommentRead]:
    get_order_or_404(db, order_id)

    rows = (
        db.query(OrderComment)
        .options(joinedload(OrderComment.operator))
        .filter(OrderComment.order_id == order_id)
        .order_by(OrderComment.created_at.desc(), OrderComment.id.desc())
        .all()
    )

    return [
        OperatorOrderCommentRead(
            id=row.id,
            order_id=row.order_id,
            operator_id=row.operator_id,
            operator_username=getattr(row.operator, "username", None),
            comment_text=row.comment_text,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.post("/{order_id}/comments", response_model=OperatorOrderCommentRead, status_code=status.HTTP_201_CREATED)
def post_operator_order_comment(
    order_id: int,
    payload: OperatorOrderCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorOrderCommentRead:
    get_order_or_404(db, order_id)

    row = add_order_comment(
        db=db,
        order_id=order_id,
        operator_id=current_user.id,
        comment_text=payload.comment_text,
    )
    db.commit()
    db.refresh(row)

    return OperatorOrderCommentRead(
        id=row.id,
        order_id=row.order_id,
        operator_id=row.operator_id,
        operator_username=getattr(current_user, "username", None),
        comment_text=row.comment_text,
        created_at=row.created_at,
    )


@router.post("/{order_id}/manual-review", response_model=OperatorActionResult)
def send_order_to_manual_review_route(
    order_id: int,
    payload: OperatorManualReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)

    order.manual_review_required = True
    order.manual_review_reason = payload.reason
    order.priority_code = "high"

    add_order_comment(
        db=db,
        order_id=order.id,
        operator_id=current_user.id,
        comment_text=payload.comment or f"Manual review: {payload.reason}",
    )

    db.commit()
    return OperatorActionResult(message="Заказ передан в ручную проверку.")


@router.post("/{order_id}/refund", response_model=OperatorActionResult)
def refund_operator_order_route(
    order_id: int,
    payload: OperatorRefundRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)

    if order.order_status not in {"paid", "ticketed"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Возврат возможен только для оплаченного или выпущенного заказа.",
        )

    old_status = order.order_status
    order.order_status = "refunded"
    order.priority_code = "normal"

    add_status_history(
        db=db,
        order=order,
        old_status=old_status,
        new_status="refunded",
        changed_by_user_id=current_user.id,
        reason=payload.reason,
    )

    add_order_comment(
        db=db,
        order_id=order.id,
        operator_id=current_user.id,
        comment_text=payload.comment or f"Refund requested: {payload.reason}",
    )

    db.commit()
    return OperatorActionResult(message="Возврат по заказу оформлен.")


@router.post("/{order_id}/reissue", response_model=OperatorActionResult)
def reissue_operator_order_route(
    order_id: int,
    payload: OperatorReissueRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_operator_or_admin),
) -> OperatorActionResult:
    order = get_order_or_404(db, order_id)

    if order.order_status != "ticketed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Перевыпуск возможен только для выпущенного билета.",
        )

    order.manual_review_required = True
    order.manual_review_reason = f"reissue: {payload.reason}"
    order.priority_code = "high"

    add_order_comment(
        db=db,
        order_id=order.id,
        operator_id=current_user.id,
        comment_text=payload.comment or f"Reissue requested: {payload.reason}",
    )

    db.commit()
    return OperatorActionResult(message="Запрос на перевыпуск зарегистрирован.")