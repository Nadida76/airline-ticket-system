from __future__ import annotations

from sqlalchemy import BigInteger, Boolean, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ServiceClass(Base):
    __tablename__ = "service_classes"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    class_name: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    class_code: Mapped[str] = mapped_column(String(10), nullable=False, unique=True)
    baggage_allowance_kg: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    cabin_baggage_kg: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    refundable: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    exchangeable: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false")
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    fares = relationship("Fare", back_populates="service_class")
