from __future__ import annotations

import logging

import asyncio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import SessionLocal
from app.services.reservation_expiration_service import reservation_expiration_loop
from app.routers.auth import router as auth_router
from app.routers.notifications import router as notifications_router
from app.routers.operator_orders import router as operator_orders_router
from app.routers.operator import router as operator_router
from app.routers.airports import router as airports_router
from app.core.config import settings
from app.database import Base, check_db_connection, engine
from app.models import (  # noqa: F401
    Airline,
    Airport,
    AuthSession,
    Fare,
    Flight,
    Notification,
    Order,
    Passenger,
    PasswordResetToken,
    Payment,
    Route,
    ServiceClass,
    Ticket,
    User,
)
from app.routers import (
    admin,
    airline,
    auth,
    airports,
    fares,
    flights,
    notifications,
    operator,
    orders,
    payments,
    routes,
    service_classes,
    tickets,
    users,
    aircrafts,
)


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title=settings.APP_TITLE, version=settings.APP_VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def start_reservation_expiration_worker():
    app.state.reservation_expiration_task = asyncio.create_task(
        reservation_expiration_loop(SessionLocal, interval_seconds=60)
    )

@app.on_event("shutdown")
async def stop_reservation_expiration_worker():
    task = getattr(app.state, "reservation_expiration_task", None)
    if task:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass

@app.on_event("startup")
def startup_event() -> None:
    logger.info("Starting %s", settings.APP_TITLE)
    db_ok = check_db_connection()
    if not db_ok:
        logger.warning("Database is unavailable during startup")
        app.state.db_available = False
        return

    app.state.db_available = True
    Base.metadata.create_all(bind=engine)
    logger.info("Database metadata checked successfully")

    from app.database import SessionLocal



app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(flights.router)
app.include_router(orders.router)
app.include_router(payments.router)
app.include_router(tickets.router)
app.include_router(fares.router)
app.include_router(routes.router)
app.include_router(service_classes.router)
app.include_router(notifications.router)
app.include_router(operator.router)
app.include_router(airports.router)
app.include_router(airline.router)
app.include_router(users.router)
app.include_router(aircrafts.router)
app.include_router(notifications_router)
app.include_router(auth_router)
app.include_router(operator_router)
app.include_router(operator_orders_router)
app.include_router(airports_router)

@app.get("/")
def root() -> dict[str, str]:
    return {
        "message": settings.APP_TITLE,
        "status": "running",
        "database": "postgresql",
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    db_status = check_db_connection()
    return {
        "status": "healthy" if db_status else "unhealthy",
        "database": "connected" if db_status else "disconnected",
    }
