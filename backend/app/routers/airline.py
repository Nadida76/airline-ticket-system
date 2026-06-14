from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.deps import get_db
from app.models.airline import Airline
from app.schemas.airline import AirlineAdminRead, AirlineCreate, AirlineRead, AirlineUpdate

router = APIRouter(prefix="/airlines", tags=["airlines"], dependencies=[Depends(require_roles("admin"))])


@router.get("", response_model=list[AirlineAdminRead])
def list_airlines(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Airline).order_by(Airline.id.asc())

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            Airline.airline_name.ilike(q)
            | Airline.iata_code.ilike(q)
            | Airline.icao_code.ilike(q)
            | Airline.country.ilike(q)
            | Airline.status.ilike(q)
        )

    return query.all()


@router.get("/{airline_id}", response_model=AirlineAdminRead)
def get_airline(airline_id: int, db: Session = Depends(get_db)):
    airline = db.query(Airline).filter(Airline.id == airline_id).first()
    if not airline:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Airline not found")
    return airline


@router.post("", response_model=AirlineRead, status_code=status.HTTP_201_CREATED)
def create_airline(
    payload: AirlineCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airline = Airline(**payload.model_dump())
    db.add(airline)
    db.commit()
    db.refresh(airline)
    return airline


@router.put("/{airline_id}", response_model=AirlineAdminRead)
def update_airline(
    airline_id: int,
    payload: AirlineUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airline = db.query(Airline).filter(Airline.id == airline_id).first()
    if not airline:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Airline not found")

    update_data = payload.model_dump(exclude_unset=True)

    if "status" in update_data and update_data["status"] not in {"active", "inactive"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid airline status",
        )

    for key, value in update_data.items():
        setattr(airline, key, value)

    db.commit()
    db.refresh(airline)
    return airline


@router.delete("/{airline_id}")
def delete_airline(
    airline_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airline = db.query(Airline).filter(Airline.id == airline_id).first()
    if not airline:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Airline not found")

    db.delete(airline)
    db.commit()
    return {"message": "Airline deleted successfully"}
