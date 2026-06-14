from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Flight(Base):
    __tablename__ = "flights"
    __table_args__ = (
        CheckConstraint(
            "arrival_datetime > departure_datetime",
            name="chk_flights_times",
        ),
        CheckConstraint(
            "total_seats > 0",
            name="chk_flights_total_seats",
        ),
        CheckConstraint(
            "available_seats >= 0 AND available_seats <= total_seats",
            name="chk_flights_available_seats",
        ),
        CheckConstraint(
            "flight_status IN ('scheduled', 'boarding', 'departed', 'arrived', 'cancelled', 'delayed')",
            name="chk_flights_status",
        ),
        Index("idx_flights_departure_time", "departure_datetime"),
        Index("idx_flights_airline_id", "airline_id"),
        Index("idx_flights_route_id", "route_id"),
        Index("idx_flights_aircraft_id", "aircraft_id"),
    )

    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True,
        autoincrement=True,
    )

    airline_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("airlines.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )

    route_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("routes.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )

    aircraft_id: Mapped[int | None] = mapped_column(
        BigInteger,
        ForeignKey("aircrafts.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=True,
    )

    flight_number: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        unique=True,
    )

    departure_datetime: Mapped[DateTime] = mapped_column(
        DateTime,
        nullable=False,
    )

    arrival_datetime: Mapped[DateTime] = mapped_column(
        DateTime,
        nullable=False,
    )

    # Оставляем строковое поле для удобного отображения и обратной совместимости
    aircraft_type: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )

    total_seats: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    available_seats: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    flight_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        server_default="scheduled",
    )

    terminal: Mapped[str | None] = mapped_column(String(10), nullable=True)
    gate: Mapped[str | None] = mapped_column(String(20), nullable=True)
    checkin_desks: Mapped[str | None] = mapped_column(String(30), nullable=True)
    flight_status: Mapped[str | None] = mapped_column(String(20), nullable=True, server_default="scheduled")
    delay_minutes: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")

    airline = relationship("Airline", back_populates="flights")
    route = relationship("Route", back_populates="flights")
    aircraft = relationship("Aircraft", back_populates="flights")
    fares = relationship("Fare", back_populates="flight", cascade="all, delete-orphan")
    tickets = relationship("Ticket", back_populates="flight")
    orders = relationship("Order", back_populates="flight")