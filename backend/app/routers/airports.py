from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.deps import get_db
from app.models.airport import Airport
from app.models.route import Route
from app.schemas.airport import AirportCreate, AirportRead, AirportUpdate

#router = APIRouter(prefix="/airports", tags=["airports"], dependencies=[Depends(require_roles("admin"))])
router = APIRouter(prefix="/airports", tags=["airports"])

def _airport_query(db: Session):
    return db.query(Airport)


def _normalize_iata(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = "".join(ch for ch in str(value).upper().strip() if "A" <= ch <= "Z")
    return cleaned[:3] if cleaned else None


def _normalize_icao(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = "".join(ch for ch in str(value).upper().strip() if "A" <= ch <= "Z")
    return cleaned[:4] if cleaned else None


def _serialize_airport(airport: Airport) -> AirportRead:
    return AirportRead(
        id=airport.id,
        airport_name=airport.airport_name,
        city=airport.city,
        country=airport.country,
        iata_code=airport.iata_code,
        icao_code=airport.icao_code,
        timezone_name=airport.timezone_name,
        latitude=float(airport.latitude) if airport.latitude is not None else None,
        longitude=float(airport.longitude) if airport.longitude is not None else None,
        status=airport.status,
    )


def _get_airport_or_404(db: Session, airport_id: int) -> Airport:
    airport = _airport_query(db).filter(Airport.id == airport_id).first()
    if not airport:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Airport not found",
        )
    return airport


def _ensure_unique_codes(
    db: Session,
    *,
    iata_code: str,
    icao_code: str | None,
    exclude_airport_id: int | None = None,
) -> None:
    iata_query = db.query(Airport).filter(Airport.iata_code == iata_code)
    if exclude_airport_id is not None:
        iata_query = iata_query.filter(Airport.id != exclude_airport_id)

    existing_iata = iata_query.first()
    if existing_iata:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Аэропорт с таким IATA уже существует",
        )

    if icao_code:
        icao_query = db.query(Airport).filter(Airport.icao_code == icao_code)
        if exclude_airport_id is not None:
            icao_query = icao_query.filter(Airport.id != exclude_airport_id)

        existing_icao = icao_query.first()
        if existing_icao:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Аэропорт с таким ICAO уже существует",
            )


def _ensure_airport_not_used(db: Session, airport_id: int) -> None:
    used_in_routes = (
        db.query(Route)
        .filter(
            or_(
                Route.departure_airport_id == airport_id,
                Route.arrival_airport_id == airport_id,
            )
        )
        .first()
    )

    if used_in_routes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Нельзя удалить аэропорт, который используется в маршрутах",
        )


@router.get("", response_model=list[AirportRead])
def get_airports(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    query = _airport_query(db)

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Airport.airport_name.ilike(q),
                Airport.city.ilike(q),
                Airport.country.ilike(q),
                Airport.iata_code.ilike(q),
                Airport.icao_code.ilike(q),
                Airport.timezone_name.ilike(q),
                Airport.status.ilike(q),
            )
        )

    if status_filter:
        query = query.filter(Airport.status == status_filter.strip().lower())

    airports = (
        query
        .order_by(
            Airport.country.asc(),
            Airport.city.asc(),
            Airport.airport_name.asc(),
        )
        .limit(limit)
        .all()
    )

    return [_serialize_airport(airport) for airport in airports]


@router.get("/search", response_model=list[AirportRead])
def search_airports_public(
    search: str | None = Query(default=None, min_length=1),
    limit: int = Query(default=8, ge=1, le=20),
    db: Session = Depends(get_db),
):
    query = _airport_query(db)

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Airport.airport_name.ilike(q),
                Airport.city.ilike(q),
                Airport.country.ilike(q),
                Airport.iata_code.ilike(q),
                Airport.icao_code.ilike(q),
                Airport.timezone_name.ilike(q),
            )
        )

    query = query.filter(Airport.status == "active")

    airports = (
        query
        .order_by(
            Airport.country.asc(),
            Airport.city.asc(),
            Airport.airport_name.asc(),
        )
        .limit(limit)
        .all()
    )

    return [_serialize_airport(airport) for airport in airports]


@router.get("/{airport_id}", response_model=AirportRead)
def get_airport_by_id(
    airport_id: int,
    db: Session = Depends(get_db),
):
    airport = _get_airport_or_404(db, airport_id)
    return _serialize_airport(airport)


@router.post(
    "",
    response_model=AirportRead,
    status_code=status.HTTP_201_CREATED,
)
def create_airport(
    payload: AirportCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    iata_code = _normalize_iata(payload.iata_code)
    icao_code = _normalize_icao(payload.icao_code)

    if not iata_code or len(iata_code) != 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="IATA должен содержать ровно 3 латинские буквы",
        )

    if icao_code is not None and len(icao_code) != 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ICAO должен содержать ровно 4 латинские буквы",
        )

    _ensure_unique_codes(
        db,
        iata_code=iata_code,
        icao_code=icao_code,
    )

    airport = Airport(
        airport_name=payload.airport_name.strip(),
        city=payload.city.strip(),
        country=payload.country.strip(),
        iata_code=iata_code,
        icao_code=icao_code,
        timezone_name=payload.timezone_name.strip() if payload.timezone_name else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        status=str(payload.status or "active").strip().lower(),
    )

    db.add(airport)
    db.commit()
    db.refresh(airport)

    return _serialize_airport(airport)


@router.put("/{airport_id}", response_model=AirportRead)
def update_airport(
    airport_id: int,
    payload: AirportUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airport = _get_airport_or_404(db, airport_id)
    update_data = payload.model_dump(exclude_unset=True)

    next_iata = airport.iata_code
    next_icao = airport.icao_code

    if "iata_code" in update_data:
        normalized_iata = _normalize_iata(update_data.get("iata_code"))
        if not normalized_iata or len(normalized_iata) != 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="IATA должен содержать ровно 3 латинские буквы",
            )
        next_iata = normalized_iata
        update_data["iata_code"] = normalized_iata

    if "icao_code" in update_data:
        normalized_icao = _normalize_icao(update_data.get("icao_code"))
        if normalized_icao is not None and len(normalized_icao) != 4:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="ICAO должен содержать ровно 4 латинские буквы",
            )
        next_icao = normalized_icao
        update_data["icao_code"] = normalized_icao

    _ensure_unique_codes(
        db,
        iata_code=next_iata,
        icao_code=next_icao,
        exclude_airport_id=airport_id,
    )

    if "airport_name" in update_data and update_data["airport_name"] is not None:
        update_data["airport_name"] = update_data["airport_name"].strip()

    if "city" in update_data and update_data["city"] is not None:
        update_data["city"] = update_data["city"].strip()

    if "country" in update_data and update_data["country"] is not None:
        update_data["country"] = update_data["country"].strip()

    if "timezone_name" in update_data:
        update_data["timezone_name"] = (
            update_data["timezone_name"].strip()
            if update_data["timezone_name"]
            else None
        )

    if "status" in update_data and update_data["status"] is not None:
        update_data["status"] = str(update_data["status"]).strip().lower()

    for field, value in update_data.items():
        setattr(airport, field, value)

    db.commit()
    db.refresh(airport)

    return _serialize_airport(airport)


@router.delete("/{airport_id}")
def delete_airport(
    airport_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    airport = _get_airport_or_404(db, airport_id)
    _ensure_airport_not_used(db, airport_id)

    db.delete(airport)
    db.commit()

    return {"message": "Airport deleted successfully"}