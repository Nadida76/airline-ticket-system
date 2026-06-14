from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Fare(Base):
    __tablename__ = "fares"
    __table_args__ = (
        UniqueConstraint("flight_id", "class_id", name="uq_fares_flight_class"),
        UniqueConstraint("fare_code", name="uq_fares_fare_code"),
        CheckConstraint("price > 0", name="chk_fares_price"),
        CheckConstraint("included_baggage_kg >= 0", name="chk_fares_baggage_kg"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    flight_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("flights.id", onupdate="CASCADE", ondelete="CASCADE"),
        nullable=False,
    )

    class_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("service_classes.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )

    fare_code: Mapped[str] = mapped_column(String(30), nullable=False)

    price: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)

    currency_code: Mapped[str] = mapped_column(
        String(3),
        nullable=False,
        server_default="XOF",
    )

    included_baggage_kg: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default="0",
    )

    baggage_included: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default="true",
    )

    exchange_allowed: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default="false",
    )

    refund_allowed: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default="false",
    )

    fare_rules: Mapped[str | None] = mapped_column(Text, nullable=True)

    flight = relationship("Flight", back_populates="fares")
    service_class = relationship("ServiceClass", back_populates="fares")
    tickets = relationship("Ticket", back_populates="fare")
    orders = relationship("Order", back_populates="fare")