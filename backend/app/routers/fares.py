from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_roles
from app.deps import get_db
from app.models.fare import Fare
from app.models.flight import Flight
from app.models.service_class import ServiceClass
from app.schemas.fare import FareCreate, FareDetail, FareRead, FareUpdate

router = APIRouter(
    prefix="/fares",
    tags=["fares"],
    dependencies=[Depends(require_roles("admin"))],
)


def _normalize_code_part(value: str | None, fallback: str) -> str:
    raw = str(value or "").strip().upper()
    cleaned = re.sub(r"[^A-Z0-9]+", "", raw)
    return cleaned or fallback


def _build_base_fare_code(flight: Flight, service_class: ServiceClass) -> str:
    flight_part = _normalize_code_part(getattr(flight, "flight_number", None), f"FL{flight.id}")
    class_code = getattr(service_class, "class_code", None)
    class_name = getattr(service_class, "class_name", None)
    class_part = _normalize_code_part(class_code or class_name, f"CL{service_class.id}")
    return f"FR-{flight_part}-{class_part}"[:30]


def _generate_unique_fare_code(
    db: Session,
    *,
    flight: Flight,
    service_class: ServiceClass,
    exclude_fare_id: int | None = None,
) -> str:
    base_code = _build_base_fare_code(flight, service_class)
    candidate = base_code
    counter = 2

    while True:
        query = db.query(Fare).filter(Fare.fare_code == candidate)
        if exclude_fare_id is not None:
            query = query.filter(Fare.id != exclude_fare_id)

        exists = query.first()
        if not exists:
            return candidate

        suffix = f"-{counter}"
        candidate = f"{base_code[: max(1, 30 - len(suffix))]}{suffix}"
        counter += 1


def _get_flight_or_404(db: Session, flight_id: int) -> Flight:
    flight = db.query(Flight).filter(Flight.id == flight_id).first()
    if not flight:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flight not found")
    return flight


def _get_service_class_or_404(db: Session, class_id: int) -> ServiceClass:
    service_class = db.query(ServiceClass).filter(ServiceClass.id == class_id).first()
    if not service_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service class not found")
    return service_class


def _serialize_fare_detail(fare: Fare) -> FareDetail:
    service_class = fare.service_class
    flight = fare.flight

    return FareDetail(
        id=fare.id,
        flight_id=fare.flight_id,
        class_id=fare.class_id,
        fare_code=fare.fare_code,
        price=float(fare.price),
        currency_code=fare.currency_code,
        included_baggage_kg=int(fare.included_baggage_kg or 0),
        baggage_included=bool(fare.baggage_included),
        exchange_allowed=bool(fare.exchange_allowed),
        refund_allowed=bool(fare.refund_allowed),
        fare_rules=fare.fare_rules,
        class_name=service_class.class_name if service_class else None,
        class_code=service_class.class_code if service_class else None,
        flight_number=flight.flight_number if flight else None,
    )


@router.get("", response_model=list[FareDetail])
def list_fares(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Fare)
        .options(
            joinedload(Fare.flight),
            joinedload(Fare.service_class),
        )
        .order_by(Fare.id.asc())
    )

    if search:
        q = f"%{search.strip()}%"
        query = (
            query.join(Flight, Fare.flight_id == Flight.id)
            .join(ServiceClass, Fare.class_id == ServiceClass.id)
            .filter(
                Fare.fare_code.ilike(q)
                | Flight.flight_number.ilike(q)
                | ServiceClass.class_name.ilike(q)
                | ServiceClass.class_code.ilike(q)
                | Fare.currency_code.ilike(q)
            )
        )

    fares = query.all()
    return [_serialize_fare_detail(fare) for fare in fares]


@router.get("/{fare_id}", response_model=FareDetail)
def get_fare(fare_id: int, db: Session = Depends(get_db)):
    fare = (
        db.query(Fare)
        .options(
            joinedload(Fare.flight),
            joinedload(Fare.service_class),
        )
        .filter(Fare.id == fare_id)
        .first()
    )
    if not fare:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fare not found")
    return _serialize_fare_detail(fare)


@router.post("", response_model=FareDetail, status_code=status.HTTP_201_CREATED)
def create_fare(
    payload: FareCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    if payload.price <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Price must be greater than 0",
        )

    flight = _get_flight_or_404(db, payload.flight_id)
    service_class = _get_service_class_or_404(db, payload.class_id)

    existing_pair = (
        db.query(Fare)
        .filter(Fare.flight_id == payload.flight_id, Fare.class_id == payload.class_id)
        .first()
    )
    if existing_pair:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fare for this flight and service class already exists",
        )

    included_baggage_kg = int(payload.included_baggage_kg or 0)
    baggage_included = (
        bool(payload.baggage_included)
        if payload.baggage_included is not None
        else included_baggage_kg > 0
    )

    fare = Fare(
        flight_id=payload.flight_id,
        class_id=payload.class_id,
        fare_code=_generate_unique_fare_code(db, flight=flight, service_class=service_class),
        price=payload.price,
        currency_code=payload.currency_code,
        included_baggage_kg=included_baggage_kg,
        baggage_included=baggage_included,
        exchange_allowed=bool(payload.exchange_allowed),
        refund_allowed=bool(payload.refund_allowed),
        fare_rules=payload.fare_rules,
    )

    db.add(fare)
    db.commit()
    db.refresh(fare)

    fare = (
        db.query(Fare)
        .options(
            joinedload(Fare.flight),
            joinedload(Fare.service_class),
        )
        .filter(Fare.id == fare.id)
        .first()
    )
    return _serialize_fare_detail(fare)


@router.patch("/{fare_id}", response_model=FareDetail)
def update_fare(
    fare_id: int,
    payload: FareUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    fare = (
        db.query(Fare)
        .options(
            joinedload(Fare.flight),
            joinedload(Fare.service_class),
        )
        .filter(Fare.id == fare_id)
        .first()
    )
    if not fare:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fare not found")

    update_data = payload.model_dump(exclude_unset=True)

    next_flight_id = int(update_data.get("flight_id", fare.flight_id))
    next_class_id = int(update_data.get("class_id", fare.class_id))

    if "price" in update_data and update_data["price"] is not None and update_data["price"] <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Price must be greater than 0",
        )

    flight = _get_flight_or_404(db, next_flight_id)
    service_class = _get_service_class_or_404(db, next_class_id)

    existing_pair = (
        db.query(Fare)
        .filter(
            Fare.flight_id == next_flight_id,
            Fare.class_id == next_class_id,
            Fare.id != fare_id,
        )
        .first()
    )
    if existing_pair:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fare for this flight and service class already exists",
        )

    for key, value in update_data.items():
        setattr(fare, key, value)

    if "included_baggage_kg" in update_data:
        fare.baggage_included = int(fare.included_baggage_kg or 0) > 0
    elif "baggage_included" in update_data and fare.baggage_included is False:
        fare.included_baggage_kg = 0

    if "flight_id" in update_data or "class_id" in update_data:
        fare.fare_code = _generate_unique_fare_code(
            db,
            flight=flight,
            service_class=service_class,
            exclude_fare_id=fare.id,
        )

    db.commit()
    db.refresh(fare)

    fare = (
        db.query(Fare)
        .options(
            joinedload(Fare.flight),
            joinedload(Fare.service_class),
        )
        .filter(Fare.id == fare.id)
        .first()
    )
    return _serialize_fare_detail(fare)


@router.delete("/{fare_id}")
def delete_fare(
    fare_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    fare = db.query(Fare).filter(Fare.id == fare_id).first()
    if not fare:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fare not found")

    db.delete(fare)
    db.commit()
    return {"message": "Fare deleted successfully"}