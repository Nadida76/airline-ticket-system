from __future__ import annotations

from sqlalchemy import BigInteger, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)

    user_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("users.id", onupdate="CASCADE", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    notification_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True,
    )

    message_text: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    sent_date_at: Mapped[DateTime] = mapped_column(
        DateTime,
        nullable=False,
    )

    read_date_at: Mapped[DateTime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    delivery_status: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        server_default="sent",
        index=True,
    )

    user = relationship("User", back_populates="notifications")