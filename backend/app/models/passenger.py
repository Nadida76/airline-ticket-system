from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, Date, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Passenger(Base):
    __tablename__ = "passengers"
    __table_args__ = (
        CheckConstraint(
            "gender IS NULL OR gender IN ('male', 'female', 'other')",
            name="chk_passengers_gender",
        ),
        Index("idx_passengers_order_id", "order_id"),
        Index("idx_passengers_document_number", "document_number"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    order_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("orders.id", onupdate="CASCADE", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    middle_name: Mapped[str | None] = mapped_column(String(100), nullable=True)

    birth_date: Mapped[Date] = mapped_column(Date, nullable=False)

    gender: Mapped[str | None] = mapped_column(String(20), nullable=True)
    citizenship: Mapped[str | None] = mapped_column(String(100), nullable=True)

    document_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        server_default="passport",
    )

    document_number: Mapped[str] = mapped_column(String(50), nullable=False)
    document_expiry_date: Mapped[Date | None] = mapped_column(Date, nullable=True)

    phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    email: Mapped[str | None] = mapped_column(String(150), nullable=True)

    order = relationship("Order", back_populates="passengers")
    tickets = relationship(
        "Ticket",
        back_populates="passenger",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )