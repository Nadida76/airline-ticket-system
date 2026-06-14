from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, Index, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Airport(Base):
    __tablename__ = "airports"
    __table_args__ = (
        CheckConstraint("char_length(iata_code) = 3", name="chk_airports_iata_len"),
        CheckConstraint(
            "icao_code IS NULL OR char_length(icao_code) = 4",
            name="chk_airports_icao_len",
        ),
        CheckConstraint(
            "iata_code = upper(iata_code)",
            name="chk_airports_iata_upper",
        ),
        CheckConstraint(
            "icao_code IS NULL OR icao_code = upper(icao_code)",
            name="chk_airports_icao_upper",
        ),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="chk_airports_latitude_range",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="chk_airports_longitude_range",
        ),
        CheckConstraint(
            "status IN ('active', 'inactive')",
            name="chk_airports_status",
        ),
        Index("idx_airports_city", "city"),
        Index("idx_airports_country", "country"),
        Index("idx_airports_status", "status"),
        Index("idx_airports_iata_code", "iata_code"),
        Index("idx_airports_icao_code", "icao_code"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    airport_name: Mapped[str] = mapped_column(String(200), nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    country: Mapped[str] = mapped_column(String(120), nullable=False)

    iata_code: Mapped[str] = mapped_column(String(3), nullable=False, unique=True)
    icao_code: Mapped[str | None] = mapped_column(String(4), nullable=True, unique=True)

    timezone_name: Mapped[str | None] = mapped_column(String(80), nullable=True)

    latitude: Mapped[float | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[float | None] = mapped_column(Numeric(9, 6), nullable=True)

    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active", server_default="active")

    departure_routes = relationship(
        "Route",
        foreign_keys="Route.departure_airport_id",
        back_populates="departure_airport",
    )
    arrival_routes = relationship(
        "Route",
        foreign_keys="Route.arrival_airport_id",
        back_populates="arrival_airport",
    )