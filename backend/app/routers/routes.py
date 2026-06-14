from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_roles
from app.deps import get_db
from app.models.airport import Airport
from app.models.route import Route
from app.schemas.route import RouteCreate, RouteRead, RouteUpdate

router = APIRouter(prefix="/routes", tags=["routes"])


def _route_query(db: Session):
    return db.query(Route).options(
        joinedload(Route.departure_airport),
        joinedload(Route.arrival_airport),
    )


def _build_route_code(departure_airport: Airport, arrival_airport: Airport) -> str:
    dep = (departure_airport.iata_code or "").strip().upper()
    arr = (arrival_airport.iata_code or "").strip().upper()
    if dep and arr:
        return f"{dep}-{arr}"
    return f"R-{departure_airport.id}-{arrival_airport.id}"


def _serialize_route(route: Route) -> RouteRead:
    departure_airport = route.departure_airport
    arrival_airport = route.arrival_airport

    return RouteRead(
        id=route.id,
        departure_airport_id=route.departure_airport_id,
        arrival_airport_id=route.arrival_airport_id,
        route_code=route.route_code,
        distance_km=float(route.distance_km) if route.distance_km is not None else None,
        estimated_duration_minutes=route.estimated_duration_minutes,
        is_active=bool(route.is_active),

        departure_city=departure_airport.city if departure_airport else None,
        arrival_city=arrival_airport.city if arrival_airport else None,

        departure_airport_name=departure_airport.airport_name if departure_airport else None,
        arrival_airport_name=arrival_airport.airport_name if arrival_airport else None,

        departure_iata_code=departure_airport.iata_code if departure_airport else None,
        arrival_iata_code=arrival_airport.iata_code if arrival_airport else None,
    )


def _get_airport_or_404(db: Session, airport_id: int, label: str) -> Airport:
    airport = db.query(Airport).filter(Airport.id == airport_id).first()
    if not airport:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{label} airport not found",
        )
    return airport


def _check_duplicate_pair(
    db: Session,
    departure_airport_id: int,
    arrival_airport_id: int,
    exclude_route_id: int | None = None,
) -> None:
    query = db.query(Route).filter(
        Route.departure_airport_id == departure_airport_id,
        Route.arrival_airport_id == arrival_airport_id,
    )

    if exclude_route_id is not None:
        query = query.filter(Route.id != exclude_route_id)

    existing = query.first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Маршрут с такой парой аэропортов уже существует",
        )


def _check_duplicate_code(
    db: Session,
    route_code: str | None,
    exclude_route_id: int | None = None,
) -> None:
    if not route_code:
        return

    query = db.query(Route).filter(Route.route_code == route_code)

    if exclude_route_id is not None:
        query = query.filter(Route.id != exclude_route_id)

    existing = query.first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Маршрут с таким кодом уже существует",
        )


@router.get("", response_model=list[RouteRead])
def get_routes(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = _route_query(db)

    if search:
        q = f"%{search.strip()}%"
        query = query.join(Route.departure_airport).join(
            Airport, Route.arrival_airport_id == Airport.id, isouter=True
        )

    routes = _route_query(db).all()

    if search:
        normalized_search = search.strip().lower()

        def matches(route: Route) -> bool:
            values = [
                route.route_code,
                route.departure_airport.city if route.departure_airport else None,
                route.arrival_airport.city if route.arrival_airport else None,
                route.departure_airport.airport_name if route.departure_airport else None,
                route.arrival_airport.airport_name if route.arrival_airport else None,
                route.departure_airport.iata_code if route.departure_airport else None,
                route.arrival_airport.iata_code if route.arrival_airport else None,
            ]
            return normalized_search in " ".join(
                [str(value or "") for value in values]
            ).lower()

        routes = [route for route in routes if matches(route)]

    routes.sort(
        key=lambda item: (
            str(item.route_code or ""),
            str(item.departure_airport.city if item.departure_airport else ""),
        )
    )

    return [_serialize_route(route) for route in routes]


@router.get("/{route_id}", response_model=RouteRead)
def get_route_by_id(
    route_id: int,
    db: Session = Depends(get_db),
):
    route = _route_query(db).filter(Route.id == route_id).first()
    if not route:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Route not found",
        )
    return _serialize_route(route)


@router.post(
    "",
    response_model=RouteRead,
    status_code=status.HTTP_201_CREATED,
)
def create_route(
    payload: RouteCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    if payload.departure_airport_id == payload.arrival_airport_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Аэропорты отправления и прибытия должны отличаться",
        )

    departure_airport = _get_airport_or_404(
        db, payload.departure_airport_id, "Departure"
    )
    arrival_airport = _get_airport_or_404(
        db, payload.arrival_airport_id, "Arrival"
    )

    _check_duplicate_pair(
        db,
        payload.departure_airport_id,
        payload.arrival_airport_id,
    )

    route_code = (payload.route_code or "").strip().upper()
    if not route_code:
        route_code = _build_route_code(departure_airport, arrival_airport)

    _check_duplicate_code(db, route_code)

    route = Route(
        departure_airport_id=payload.departure_airport_id,
        arrival_airport_id=payload.arrival_airport_id,
        route_code=route_code,
        distance_km=payload.distance_km,
        estimated_duration_minutes=payload.estimated_duration_minutes,
        is_active=payload.is_active,
    )

    db.add(route)
    db.commit()
    db.refresh(route)

    route = _route_query(db).filter(Route.id == route.id).first()
    return _serialize_route(route)


@router.put("/{route_id}", response_model=RouteRead)
def update_route(
    route_id: int,
    payload: RouteUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    route = _route_query(db).filter(Route.id == route_id).first()
    if not route:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Route not found",
        )

    update_data = payload.model_dump(exclude_unset=True)

    departure_airport_id = update_data.get("departure_airport_id", route.departure_airport_id)
    arrival_airport_id = update_data.get("arrival_airport_id", route.arrival_airport_id)

    if departure_airport_id == arrival_airport_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Аэропорты отправления и прибытия должны отличаться",
        )

    departure_airport = _get_airport_or_404(db, departure_airport_id, "Departure")
    arrival_airport = _get_airport_or_404(db, arrival_airport_id, "Arrival")

    _check_duplicate_pair(
        db,
        departure_airport_id,
        arrival_airport_id,
        exclude_route_id=route_id,
    )

    if "route_code" in update_data:
        route_code = (update_data.get("route_code") or "").strip().upper()
        if not route_code:
          route_code = _build_route_code(departure_airport, arrival_airport)
        update_data["route_code"] = route_code
        _check_duplicate_code(db, route_code, exclude_route_id=route_id)

    for field, value in update_data.items():
        setattr(route, field, value)

    db.commit()
    db.refresh(route)

    route = _route_query(db).filter(Route.id == route.id).first()
    return _serialize_route(route)


@router.delete("/{route_id}")
def delete_route(
    route_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    route = db.query(Route).filter(Route.id == route_id).first()
    if not route:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Route not found",
        )

    db.delete(route)
    db.commit()

    return {"message": "Route deleted successfully"}