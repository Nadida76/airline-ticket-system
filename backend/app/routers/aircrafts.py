from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.deps import get_db
from app.models.aircraft import Aircraft
from app.schemas.aircraft import AircraftCreate, AircraftRead, AircraftUpdate

router = APIRouter(prefix="/aircrafts", tags=["aircrafts"])


@router.get("/", response_model=list[AircraftRead])
def get_aircrafts(
    active_only: bool = Query(default=False),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    query = db.query(Aircraft).order_by(Aircraft.aircraft_name.asc())

    if active_only:
        query = query.filter(Aircraft.is_active.is_(True))

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            Aircraft.aircraft_name.ilike(q)
            | Aircraft.aircraft_code.ilike(q)
            | Aircraft.model_name.ilike(q)
        )

    return query.all()


@router.get("/{aircraft_id}", response_model=AircraftRead)
def get_aircraft(
    aircraft_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    aircraft = db.query(Aircraft).filter(Aircraft.id == aircraft_id).first()
    if not aircraft:
        raise HTTPException(status_code=404, detail="Aircraft not found")
    return aircraft


@router.post("/", response_model=AircraftRead, status_code=status.HTTP_201_CREATED)
def create_aircraft(
    payload: AircraftCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    if payload.seats_count <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="seats_count must be > 0",
        )

    existing = (
        db.query(Aircraft)
        .filter(Aircraft.aircraft_code == payload.aircraft_code)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Aircraft code already exists",
        )

    aircraft = Aircraft(**payload.model_dump())
    db.add(aircraft)
    db.commit()
    db.refresh(aircraft)
    return aircraft


@router.put("/{aircraft_id}", response_model=AircraftRead)
def update_aircraft(
    aircraft_id: int,
    payload: AircraftUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    aircraft = db.query(Aircraft).filter(Aircraft.id == aircraft_id).first()
    if not aircraft:
        raise HTTPException(status_code=404, detail="Aircraft not found")

    update_data = payload.model_dump(exclude_unset=True)

    if "seats_count" in update_data and update_data["seats_count"] <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="seats_count must be > 0",
        )

    if "aircraft_code" in update_data:
        existing = (
            db.query(Aircraft)
            .filter(
                Aircraft.aircraft_code == update_data["aircraft_code"],
                Aircraft.id != aircraft_id,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Aircraft code already exists",
            )

    for field, value in update_data.items():
        setattr(aircraft, field, value)

    db.commit()
    db.refresh(aircraft)
    return aircraft


@router.delete("/{aircraft_id}")
def delete_aircraft(
    aircraft_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    aircraft = db.query(Aircraft).filter(Aircraft.id == aircraft_id).first()
    if not aircraft:
        raise HTTPException(status_code=404, detail="Aircraft not found")

    db.delete(aircraft)
    db.commit()
    return {"message": "Aircraft deleted successfully"}