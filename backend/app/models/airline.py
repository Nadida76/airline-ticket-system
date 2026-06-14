from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Airline(Base):
    __tablename__ = "airlines"
    __table_args__ = (
        CheckConstraint("status IN ('active', 'inactive')", name="chk_airlines_status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    airline_name: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    iata_code: Mapped[str | None] = mapped_column(String(2), nullable=True, unique=True)
    icao_code: Mapped[str | None] = mapped_column(String(3), nullable=True, unique=True)
    country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    contact_email: Mapped[str | None] = mapped_column(String(150), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="active")

    flights = relationship("Flight", back_populates="airline")
