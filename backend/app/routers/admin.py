from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.deps import get_db
from app.models import Airline, Airport, Fare, Flight, Notification, Order, Payment, Route, ServiceClass, Ticket, User

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_roles("admin"))],
)


@router.get("/dashboard/stats")
def get_admin_dashboard_stats(db: Session = Depends(get_db)):
    return {
        "users": db.query(User).count(),
        "flights": db.query(Flight).count(),
        "orders": db.query(Order).count(),
        "payments": db.query(Payment).count(),
        "tickets": db.query(Ticket).count(),
        "routes": db.query(Route).count(),
        "fares": db.query(Fare).count(),
        "airlines": db.query(Airline).count(),
        "airports": db.query(Airport).count(),
        "service_classes": db.query(ServiceClass).count(),
        "notifications": db.query(Notification).count(),
    }
