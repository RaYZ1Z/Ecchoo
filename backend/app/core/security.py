from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings


pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def _create_token(
    subject: str | int,
    expires_delta: timedelta,
    secret_key: str,
    algorithm: str,
    additional_claims: Dict[str, Any] | None = None,
) -> str:
    to_encode: Dict[str, Any] = {"sub": str(subject), "iat": datetime.now(timezone.utc)}
    to_encode["exp"] = to_encode["iat"] + expires_delta
    if additional_claims:
        to_encode.update(additional_claims)
    return jwt.encode(to_encode, secret_key, algorithm=algorithm)


def create_access_token(subject: str | int, extra_claims: Dict[str, Any] | None = None) -> str:
    expires = timedelta(minutes=settings.access_token_expire_minutes)
    return _create_token(
        subject=subject,
        expires_delta=expires,
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        additional_claims=extra_claims,
    )


def create_refresh_token(subject: str | int, extra_claims: Dict[str, Any] | None = None) -> str:
    expires = timedelta(minutes=settings.refresh_token_expire_minutes)
    return _create_token(
        subject=subject,
        expires_delta=expires,
        secret_key=settings.jwt_refresh_secret_key,
        algorithm=settings.jwt_algorithm,
        additional_claims=extra_claims,
    )


def decode_token(token: str, *, refresh: bool = False) -> Dict[str, Any]:
    secret_key = settings.jwt_refresh_secret_key if refresh else settings.jwt_secret_key
    try:
        return jwt.decode(token, secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError as exc:  # pragma: no cover - handled by dependency
        raise ValueError("Invalid token") from exc
