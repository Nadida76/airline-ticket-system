from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.deps import get_db
from app.models.service_class import ServiceClass
from app.schemas.service_class import ServiceClassAdminRead, ServiceClassCreate, ServiceClassRead, ServiceClassUpdate

router = APIRouter(prefix="/service-classes", tags=["service-classes"], dependencies=[Depends(require_roles("admin"))])


@router.get("", response_model=list[ServiceClassAdminRead])
def list_service_classes(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(ServiceClass).order_by(ServiceClass.id.asc())

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            ServiceClass.class_name.ilike(q)
            | ServiceClass.class_code.ilike(q)
            | ServiceClass.description.ilike(q)
        )

    return query.all()


@router.get("/by-code/{class_code}", response_model=ServiceClassRead)
def get_service_class_by_code(class_code: str, db: Session = Depends(get_db)):
    service_class = db.query(ServiceClass).filter(ServiceClass.class_code == class_code).first()
    if not service_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service class not found")
    return service_class


@router.get("/{class_id}", response_model=ServiceClassAdminRead)
def get_service_class(class_id: int, db: Session = Depends(get_db)):
    service_class = db.query(ServiceClass).filter(ServiceClass.id == class_id).first()
    if not service_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service class not found")
    return service_class


@router.post("", response_model=ServiceClassRead, status_code=status.HTTP_201_CREATED)
def create_service_class(
    payload: ServiceClassCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    service_class = ServiceClass(**payload.model_dump())
    db.add(service_class)
    db.commit()
    db.refresh(service_class)
    return service_class


@router.put("/{class_id}", response_model=ServiceClassAdminRead)
def update_service_class(
    class_id: int,
    payload: ServiceClassUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    service_class = db.query(ServiceClass).filter(ServiceClass.id == class_id).first()
    if not service_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service class not found")

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(service_class, key, value)

    db.commit()
    db.refresh(service_class)
    return service_class


@router.delete("/{class_id}")
def delete_service_class(
    class_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_roles("admin")),
):
    service_class = db.query(ServiceClass).filter(ServiceClass.id == class_id).first()
    if not service_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service class not found")

    db.delete(service_class)
    db.commit()
    return {"message": "Service class deleted successfully"}
