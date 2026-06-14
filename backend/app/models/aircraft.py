from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Aircraft(Base):
    __tablename__ = "aircrafts"
    __table_args__ = (
        CheckConstraint("seats_count > 0", name="chk_aircrafts_seats_count"),
        Index("idx_aircrafts_name", "aircraft_name"),
        Index("idx_aircrafts_active", "is_active"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    aircraft_code: Mapped[str] = mapped_column(String(20), nullable=False, unique=True)
    aircraft_name: Mapped[str] = mapped_column(String(100), nullable=False)
    model_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    seats_count: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true")

    flights = relationship("Flight", back_populates="aircraft")