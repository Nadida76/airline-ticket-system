from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, DateTime, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('passenger', 'operator', 'admin', 'service')", name="chk_users_role"),
        CheckConstraint("account_status IN ('active', 'blocked', 'inactive')", name="chk_users_status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    role: Mapped[str] = mapped_column(String(30), nullable=False, server_default="passenger")
    registration_date: Mapped[DateTime] = mapped_column(DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP"))
    account_status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="active")

    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    # Существующая связь с заказами пользователя
    orders = relationship("Order", back_populates="user", foreign_keys="[Order.user_id]")
    # Новая связь для назначенных заказов оператора
    assigned_orders = relationship("Order", back_populates="assigned_operator", foreign_keys="[Order.assigned_operator_id]")
    
    notifications = relationship("Notification", back_populates="user")
    auth_sessions = relationship(
        "AuthSession",
        back_populates="user",
        cascade="all, delete-orphan",
    )
