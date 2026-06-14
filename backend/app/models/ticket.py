from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Ticket(Base):
    __tablename__ = "tickets"
    __table_args__ = (
        CheckConstraint("baggage_count >= 0", name="chk_tickets_baggage_count"),
        CheckConstraint("ticket_status IN ('issued', 'void', 'refunded', 'used')", name="chk_tickets_status"),
        Index("idx_tickets_order_id", "order_id"),
        Index("idx_tickets_passenger_id", "passenger_id"),
        Index("idx_tickets_flight_id", "flight_id"),
        Index("idx_tickets_fare_id", "fare_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("orders.id", onupdate="CASCADE", ondelete="CASCADE"),
        nullable=False,
    )
    passenger_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("passengers.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )
    flight_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("flights.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )
    fare_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("fares.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )
    ticket_number: Mapped[str] = mapped_column(String(30), nullable=False, unique=True)
    booking_reference: Mapped[str | None] = mapped_column(String(40), nullable=True)
    seat_number: Mapped[str | None] = mapped_column(String(10), nullable=True)
    baggage_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    ticket_status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="issued")
    issued_at: Mapped[DateTime] = mapped_column(DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP"))

    order = relationship("Order", back_populates="tickets")
    passenger = relationship("Passenger", back_populates="tickets")
    flight = relationship("Flight", back_populates="tickets")
    fare = relationship("Fare", back_populates="tickets")
