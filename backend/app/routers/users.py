from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import hash_password, require_roles
from app.deps import get_db
from app.models.user import User
from app.schemas.user import UserAdminRead, UserCreate, UserUpdate

router = APIRouter(prefix="/users", tags=["users"], dependencies=[Depends(require_roles("admin"))])


ALLOWED_ROLES = {"passenger", "operator", "admin", "service"}
ALLOWED_STATUSES = {"active", "blocked", "inactive"}


@router.get("/", response_model=list[UserAdminRead])
def get_all_users(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(User).order_by(User.id.desc())

    if search:
        q = f"%{search.strip()}%"
        query = query.filter(
            User.username.ilike(q)
            | User.email.ilike(q)
            | User.role.ilike(q)
            | User.account_status.ilike(q)
        )

    return query.all()


@router.post("/", response_model=UserAdminRead, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserCreate, db: Session = Depends(get_db)):
    if payload.role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недопустимая роль пользователя",
        )

    if payload.account_status not in ALLOWED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недействительный статус учетной записи",
        )

    normalized_username = payload.username.strip()
    normalized_email = str(payload.email).strip().lower()

    existing_username = db.query(User).filter(User.username == normalized_username).first()
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Имя пользователя уже существует",
        )

    existing_email = db.query(User).filter(User.email == normalized_email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Электронная почта уже существует",
        )

    user = User(
        username=normalized_username,
        password_hash=hash_password(payload.password),
        email=normalized_email,
        phone=payload.phone.strip() if payload.phone else None,
        role=payload.role,
        account_status=payload.account_status,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


@router.get("/{user_id}", response_model=UserAdminRead)
def get_user_by_id(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    return user


@router.put("/{user_id}", response_model=UserAdminRead)
def update_user(user_id: int, payload: UserUpdate, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    update_data = payload.model_dump(exclude_unset=True)

    if "role" in update_data and update_data["role"] not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недопустимая роль пользователя",
        )

    if "account_status" in update_data and update_data["account_status"] not in ALLOWED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недействительный статус учетной записи",
        )

    if "email" in update_data:
        update_data["email"] = str(update_data["email"]).strip().lower()
        existing_email = (
            db.query(User)
            .filter(User.email == update_data["email"], User.id != user_id)
            .first()
        )
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Электронная почта уже существует",
            )

    if "phone" in update_data:
        update_data["phone"] = update_data["phone"].strip() if update_data["phone"] else None

    if "password" in update_data:
        user.password_hash = hash_password(update_data.pop("password"))

    for field, value in update_data.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)

    return user


@router.delete("/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(user)
    db.commit()

    return {"message": "Пользователь успешно удален"}