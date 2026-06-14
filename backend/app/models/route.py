from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, CheckConstraint, ForeignKey, Index, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Route(Base):
    __tablename__ = "routes"
    __table_args__ = (
        CheckConstraint("distance_km > 0", name="chk_routes_distance_positive"),
        CheckConstraint(
            "estimated_duration_minutes > 0",
            name="chk_routes_duration_positive",
        ),
        Index("idx_routes_departure_airport_id", "departure_airport_id"),
        Index("idx_routes_arrival_airport_id", "arrival_airport_id"),
        Index("idx_routes_route_code", "route_code"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    departure_airport_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("airports.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )
    arrival_airport_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("airports.id", onupdate="CASCADE", ondelete="RESTRICT"),
        nullable=False,
    )

    route_code: Mapped[str | None] = mapped_column(String(30), nullable=True, unique=True)
    distance_km: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True)
    estimated_duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")

    departure_airport = relationship(
        "Airport",
        foreign_keys=[departure_airport_id],
        back_populates="departure_routes",
    )
    arrival_airport = relationship(
        "Airport",
        foreign_keys=[arrival_airport_id],
        back_populates="arrival_routes",
    )

    flights = relationship("Flight", back_populates="route")