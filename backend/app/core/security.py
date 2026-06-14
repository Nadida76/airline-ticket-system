from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from datetime import UTC, datetime
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.deps import get_db
from app.models.auth_session import AuthSession
from app.models.user import User
from passlib.context import CryptContext

bearer_scheme = HTTPBearer(auto_error=False)
TOKEN_BLACKLIST: set[str] = set()
PBKDF2_ITERATIONS = 120_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def verify_password(plain_password: str, password_hash: str) -> bool:
    if password_hash.startswith("pbkdf2_sha256$"):
        try:
            _, iterations_raw, salt, digest = password_hash.split("$", 3)
            iterations = int(iterations_raw)
        except ValueError:
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        ).hex()
        return hmac.compare_digest(candidate, digest)

    legacy_hash = hashlib.sha256(plain_password.encode("utf-8")).hexdigest()
    return hmac.compare_digest(legacy_hash, password_hash)


def _b64_encode(data: dict[str, Any]) -> str:
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("utf-8").rstrip("=")


def _b64_decode(raw: str) -> dict[str, Any]:
    padding = "=" * (-len(raw) % 4)
    decoded = base64.urlsafe_b64decode(f"{raw}{padding}".encode("utf-8")).decode("utf-8")
    return json.loads(decoded)


def fingerprint_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def revoke_access_token(token: str) -> None:
    TOKEN_BLACKLIST.add(fingerprint_token(token))


def is_token_revoked(token: str) -> bool:
    return fingerprint_token(token) in TOKEN_BLACKLIST


def _sign_token(header: str, payload: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        f"{header}.{payload}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def create_signed_token(payload: dict[str, Any], token_type: str) -> str:
    header = _b64_encode({"alg": settings.ALGORITHM, "typ": "Bearer"})
    payload = _b64_encode({**payload, "typ": token_type})
    signature = _sign_token(header, payload)
    return f"{header}.{payload}.{signature}"


def create_access_token(user: User, session_uuid: str) -> str:
    return create_signed_token(
        {
            "sub": str(user.id),
            "username": user.username,
            "role": user.role,
            "session_uuid": session_uuid,
            "exp": int(time.time()) + settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        },
        token_type="access",
    )


def create_refresh_token(user: User, session_uuid: str) -> str:
    return create_signed_token(
        {
            "sub": str(user.id),
            "username": user.username,
            "role": user.role,
            "session_uuid": session_uuid,
            "exp": int(time.time()) + settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        },
        token_type="refresh",
    )


def decode_signed_token(token: str, expected_type: str | None = None) -> dict[str, Any]:
    if is_token_revoked(token):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token has been revoked")

    try:
        header, payload, signature = token.split(".")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc

    expected_signature = _sign_token(header, payload)
    if not hmac.compare_digest(signature, expected_signature):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token signature")

    token_payload = _b64_decode(payload)
    exp = int(token_payload.get("exp", 0))
    if exp < int(time.time()):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired")

    token_type = token_payload.get("typ")
    if expected_type and token_type != expected_type:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    return token_payload


def get_bearer_token(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> str:
    if credentials is None or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    return credentials.credentials


def get_active_session_from_payload(payload: dict[str, Any], db: Session) -> AuthSession:
    session_uuid = payload.get("session_uuid")
    if not session_uuid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    session = db.query(AuthSession).filter(AuthSession.session_uuid == session_uuid).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session not found")

    now = datetime.now(UTC).replace(tzinfo=None)
    if session.revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session has been revoked")
    if session.expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired")

    return session


def get_current_user(
    token: str = Depends(get_bearer_token),
    db: Session = Depends(get_db),
) -> User:
    payload = decode_signed_token(token, expected_type="access")
    session = get_active_session_from_payload(payload, db)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    if user.account_status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is not active")

    session.last_used_at = datetime.now(UTC).replace(tzinfo=None)
    db.commit()
    return user


def require_roles(*allowed_roles: str):
    def _require_role(current_user: User = Depends(get_current_user)) -> User:
        if allowed_roles and current_user.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return current_user

    return _require_role


def is_staff(user: User) -> bool:
    return user.role in {"admin", "operator"}


def ensure_owner_or_staff(
    owner_user_id: int | None,
    current_user: User,
    resource_name: str = "Resource",
) -> User:
    if is_staff(current_user):
        return current_user

    if owner_user_id is None or int(owner_user_id) != int(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied to requested {resource_name.lower()}",
        )

    return current_user


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)