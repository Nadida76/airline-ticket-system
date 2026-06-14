from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    CheckConstraint,
    Boolean,
    Column,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime

from app.database import Base


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("total_amount >= 0", name="chk_orders_total_amount_non_negative"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    user_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("users.id", onupdate="CASCADE", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    flight_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("flights.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    fare_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("fares.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    order_number: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        unique=True,
        index=True,
    )

    order_date_created_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        default=datetime.now,  
    )

    order_status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        server_default="created",
        index=True,
    )

    total_amount: Mapped[float] = mapped_column(
        Numeric(12, 2),
        nullable=False,
        server_default="0",
    )

    currency_code: Mapped[str] = mapped_column(
        String(3),
        nullable=False,
        server_default="XOF",
    )

    payment_deadline: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    comment: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    
    assigned_operator_id = Column(
        BigInteger,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    
    assigned_at = Column(DateTime, nullable=True)
    
    priority_code: Mapped[str | None] = mapped_column(
        String(20), 
        nullable=True, 
        server_default="normal"
    )
    
    manual_review_required: Mapped[bool] = mapped_column(
        Boolean, 
        nullable=False, 
        server_default="false"
    )
    
    manual_review_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    
    cancel_reason_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    
    cancel_reason_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    fare = relationship("Fare", back_populates="orders")
    flight = relationship("Flight", back_populates="orders")
    # Relationships с явным указанием foreign_keys
    user = relationship(
        "User", 
        back_populates="orders",
        foreign_keys=[user_id]  # Явно указываем, что это связь через user_id
    )
    
    assigned_operator = relationship(
        "User", 
        foreign_keys=[assigned_operator_id],  # Явно указываем foreign_keys для этого отношения
        back_populates="assigned_orders"  # Нужно будет добавить это поле в модель User
    )

    passengers = relationship(
        "Passenger",
        back_populates="order",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    payments = relationship(
        "Payment",
        back_populates="order",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    tickets = relationship(
        "Ticket",
        back_populates="order",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    comments = relationship(
        "OrderComment",
        back_populates="order",
        cascade="all, delete-orphan"
    )
    
    status_history = relationship(
        "OrderStatusHistory", 
        back_populates="order", 
        cascade="all, delete-orphan"
    )