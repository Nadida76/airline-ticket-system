from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.common import ORMBaseModel


class RouteBase(BaseModel):
    departure_airport_id: int = Field(..., gt=0)
    arrival_airport_id: int = Field(..., gt=0)
    route_code: Optional[str] = Field(default=None, max_length=30)
    distance_km: float = Field(..., gt=0)
    estimated_duration_minutes: int = Field(..., gt=0)
    is_active: bool = True


class RouteCreate(RouteBase):
    pass


class RouteUpdate(BaseModel):
    departure_airport_id: Optional[int] = Field(default=None, gt=0)
    arrival_airport_id: Optional[int] = Field(default=None, gt=0)
    route_code: Optional[str] = Field(default=None, max_length=30)
    distance_km: Optional[float] = Field(default=None, gt=0)
    estimated_duration_minutes: Optional[int] = Field(default=None, gt=0)
    is_active: Optional[bool] = None


class RouteRead(ORMBaseModel):
    id: int
    departure_airport_id: int
    arrival_airport_id: int
    route_code: Optional[str] = None
    distance_km: Optional[float] = None
    estimated_duration_minutes: Optional[int] = None
    is_active: bool

    departure_city: Optional[str] = None
    arrival_city: Optional[str] = None

    departure_airport_name: Optional[str] = None
    arrival_airport_name: Optional[str] = None

    departure_iata_code: Optional[str] = None
    arrival_iata_code: Optional[str] = None
