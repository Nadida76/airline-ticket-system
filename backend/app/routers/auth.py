from __future__ import annotations
import os
import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_signed_token,
    get_active_session_from_payload,
    get_bearer_token,
    get_current_user,
    hash_password,
    revoke_access_token,
    verify_password,
)
from app.deps import get_db
from app.models.auth_session import AuthSession
from app.models.password_reset_token import PasswordResetToken
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    RefreshTokenRequest,
    RegisterRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    UpdateProfileRequest,
)
from app.schemas.user import UserRead
from app.core.security import get_password_hash

router = APIRouter(prefix="/auth", tags=["auth"])


def _create_login_response(
    user: User,
    db: Session,
    request: Request | None = None,
) -> LoginResponse:
    session_uuid = uuid4().hex
    refresh_expires_at = (
        datetime.now(UTC).replace(tzinfo=None)
        + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    )

    refresh_token = create_refresh_token(user, session_uuid)

    session = AuthSession(
        user_id=user.id,
        session_uuid=session_uuid,
        refresh_token_hash=hashlib.sha256(refresh_token.encode("utf-8")).hexdigest(),
        expires_at=refresh_expires_at,
        revoked_at=None,
        user_agent=request.headers.get("user-agent") if request else None,
        ip_address=request.client.host if request and request.client else None,
    )

    db.add(session)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(user, session_uuid)

    return LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=user,
    )


def _revoke_all_user_sessions(db: Session, user_id: int) -> None:
    now = datetime.now(UTC).replace(tzinfo=None)

    (
        db.query(AuthSession)
        .filter(
            AuthSession.user_id == user_id,
            AuthSession.revoked_at.is_(None),
        )
        .update({AuthSession.revoked_at: now}, synchronize_session=False)
    )

    db.commit()


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    username = payload.username.strip()
    email = str(payload.email).strip().lower()

    existing_username = db.query(User).filter(User.username == username).first()
    if existing_username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Имя пользователя уже существует",
        )

    existing_email = db.query(User).filter(User.email == email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Электронная почта уже существует",
        )

    user = User(
        username=username,
        password_hash=hash_password(payload.password),
        email=email,
        phone=payload.phone.strip() if payload.phone else None,
        role="passenger",
        account_status="active",
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return _create_login_response(user, db, request)


@router.post("/login", response_model=LoginResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    username = payload.username.strip()

    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверное имя пользователя или пароль",
        )

    if user.account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Учетная запись пользователя не активна",
        )

    return _create_login_response(user, db, request)


@router.post("/refresh", response_model=LoginResponse)
def refresh_session(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
):
    refresh_token = payload.refresh_token
    token_payload = decode_signed_token(refresh_token, expected_type="refresh")
    session = get_active_session_from_payload(token_payload, db)

    hashed_refresh = hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()
    if session.refresh_token_hash != hashed_refresh:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Токен обновления не соответствует текущему сеансу",
        )

    user = db.query(User).filter(User.id == int(token_payload["sub"])).first()
    if not user or user.account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Пользователь недоступен для обновления",
        )

    new_refresh_token = create_refresh_token(user, session.session_uuid)
    session.refresh_token_hash = hashlib.sha256(
        new_refresh_token.encode("utf-8")
    ).hexdigest()
    session.last_used_at = datetime.now(UTC).replace(tzinfo=None)

    db.commit()

    new_access_token = create_access_token(user, session.session_uuid)

    return LoginResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        user=user,
    )


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserRead)
def update_me(
    payload: UpdateProfileRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    update_data = payload.model_dump(exclude_unset=True)

    if "username" in update_data and update_data["username"]:
        username = update_data["username"].strip()
        existing_username = (
            db.query(User)
            .filter(User.username == username, User.id != current_user.id)
            .first()
        )
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Имя пользователя уже существует",
            )
        current_user.username = username

    if "email" in update_data and update_data["email"]:
        email = str(update_data["email"]).strip().lower()
        existing_email = (
            db.query(User)
            .filter(User.email == email, User.id != current_user.id)
            .first()
        )
        if existing_email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Электронная почта уже существует",
            )
        current_user.email = email

    if "phone" in update_data:
        current_user.phone = update_data["phone"].strip() if update_data["phone"] else None

    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    token: str = Depends(get_bearer_token),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Текущий пароль неверен",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Новый пароль должен быть другим",
        )

    current_user.password_hash = hash_password(payload.new_password)
    db.commit()

    _revoke_all_user_sessions(db, current_user.id)
    revoke_access_token(token)

    return MessageResponse(
        message="Пароль успешно изменен. Все сеансы закрыты. Пожалуйста, войдите снова."
    )


RESET_TOKEN_TTL_HOURS = 1


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

def _build_reset_url(token: str) -> str:
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
    return f"{frontend_url}/reset-password?token={token}"


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    status_code=status.HTTP_200_OK,
)
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    email = payload.email.strip().lower()

    user = (
        db.query(User)
        .filter(func.lower(User.email) == email)
        .first()
    )

    message = "Если учетная запись существует, был создан токен для сброса пароля."

    if not user:
        return ForgotPasswordResponse(message=message)

    now = datetime.utcnow()

    # делаем старые незавершённые токены недействительными
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update(
        {"used_at": now},
        synchronize_session=False,
    )

    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_reset_token(raw_token)
    expires_at = now + timedelta(hours=RESET_TOKEN_TTL_HOURS)

    token_row = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
        used_at=None,
        created_at=now,
    )

    db.add(token_row)
    db.commit()

    return ForgotPasswordResponse(
        message=message,
        reset_token=raw_token,
        reset_url=_build_reset_url(raw_token),
        expires_at=expires_at,
    )


@router.post(
    "/reset-password",
    response_model=ResetPasswordResponse,
    status_code=status.HTTP_200_OK,
)
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
) -> ResetPasswordResponse:
    raw_token = payload.token.strip()
    token_hash = _hash_reset_token(raw_token)
    now = datetime.utcnow()

    reset_row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )

    if not reset_row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Недействительный токен сброса пароля",
        )

    if reset_row.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Срок действия токена истёк",
        )

    user = db.query(User).filter(User.id == reset_row.user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Пользователь не найден",
        )

    user.hashed_password = get_password_hash(payload.new_password)
    reset_row.used_at = now

    db.commit()

    from app.models.auth_session import AuthSession

    db.query(AuthSession).filter(
        AuthSession.user_id == user.id,
        AuthSession.revoked_at.is_(None),
    ).update(
        {"revoked_at": now},
        synchronize_session=False,
    )

    return ResetPasswordResponse(
        message="Пароль успешно обновлён"
    )


@router.post("/logout", response_model=MessageResponse)
def logout(
    token: str = Depends(get_bearer_token),
    db: Session = Depends(get_db),
):
    payload = decode_signed_token(token, expected_type="access")
    session = get_active_session_from_payload(payload, db)
    session.revoked_at = datetime.now(UTC).replace(tzinfo=None)
    db.commit()
    revoke_access_token(token)

    return MessageResponse(message="Успешно вышел из системы")


@router.post("/logout-all", response_model=MessageResponse)
def logout_all(
    token: str = Depends(get_bearer_token),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _revoke_all_user_sessions(db, current_user.id)
    revoke_access_token(token)

    return MessageResponse(message="Все сеансы были завершены")