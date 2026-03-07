from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import create_access_token, create_refresh_token, verify_password
from app.models.user import User
from app.repositories.token import RefreshTokenRepository
from app.repositories.user import UserRepository
from app.schemas import (
    EmailConfirmRequest,
    LoginResponse,
    RefreshTokenRequest,
    TokenPair,
    UserCreate,
    UserLogin,
)
from app.services.email import send_email_confirmation_code


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.user_repo = UserRepository(session)
        self.refresh_repo = RefreshTokenRepository(session)

    async def register(self, user_in: UserCreate) -> User:
        if await self.user_repo.get_by_email(user_in.email):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered",
            )
        if await self.user_repo.get_by_username(user_in.username):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken",
            )
        from app.core.security import get_password_hash

        password_hash = get_password_hash(user_in.password)
        user = await self.user_repo.create(user_in, password_hash)

        # Generate and send email confirmation code (6 hex chars).
        code = secrets.token_hex(3)
        user.email_confirm_code = code
        user.email_confirm_sent_at = datetime.now(timezone.utc)
        try:
            send_email_confirmation_code(user.email, code)
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning("Register: email send failed for %s: %s", user.email, e)
            # Регистрацию не отменяем — пользователь может запросить код повторно

        return user

    async def authenticate(self, credentials: UserLogin) -> User:
        user = await self.user_repo.get_by_email(credentials.email)
        if not user or not verify_password(credentials.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials",
            )
        if not getattr(user, "email_confirmed", True):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Подтвердите email по ссылке из письма",
            )
        return user

    async def issue_tokens(self, user: User) -> LoginResponse:
        now = datetime.now(timezone.utc)
        access_token = create_access_token(user.id, {"type": "access"})
        refresh_token = create_refresh_token(user.id, {"type": "refresh"})
        token_hash = _hash_token(refresh_token)
        expires_at = now + timedelta(minutes=settings.refresh_token_expire_minutes)
        await self.refresh_repo.create(user.id, token_hash, expires_at)
        return LoginResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60,
            refresh_expires_in=settings.refresh_token_expire_minutes * 60,
            user_id=user.id,
            issued_at=now,
        )

    async def refresh(self, payload: RefreshTokenRequest) -> TokenPair:
        token_hash = _hash_token(payload.refresh_token)
        stored = await self.refresh_repo.get_by_hash(token_hash)
        if not stored or stored.revoked or stored.expires_at < datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
            )
        user = await self.user_repo.get_by_id(stored.user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        new_access = create_access_token(user.id, {"type": "access"})
        new_refresh = create_refresh_token(user.id, {"type": "refresh", "rtid": secrets.token_hex(8)})
        new_hash = _hash_token(new_refresh)
        expires_at = datetime.now(timezone.utc) + timedelta(
            minutes=settings.refresh_token_expire_minutes
        )

        await self.refresh_repo.revoke(token_hash)
        await self.refresh_repo.create(user.id, new_hash, expires_at)

        return TokenPair(
            access_token=new_access,
            refresh_token=new_refresh,
            token_type="bearer",
            expires_in=settings.access_token_expire_minutes * 60,
            refresh_expires_in=settings.refresh_token_expire_minutes * 60,
        )

    async def logout(self, payload: RefreshTokenRequest) -> None:
        token_hash = _hash_token(payload.refresh_token)
        await self.refresh_repo.delete(token_hash)

    async def logout_all(self, user_id: int) -> None:
        await self.refresh_repo.delete_for_user(user_id)

    async def confirm_email(self, payload: EmailConfirmRequest) -> None:
        user = await self.user_repo.get_by_email(payload.email)
        if not user or not user.email_confirm_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid confirmation data",
            )
        if user.email_confirm_code != payload.code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid confirmation code",
            )
        user.email_confirmed = True
        user.email_confirm_code = None
        await self.session.flush()

    async def resend_confirmation_code(self, email: str) -> None:
        user = await self.user_repo.get_by_email(email)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Пользователь с таким email не найден",
            )
        if user.email_confirmed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email уже подтверждён",
            )
        now = datetime.now(timezone.utc)
        if user.email_confirm_sent_at:
            elapsed = (now - user.email_confirm_sent_at).total_seconds()
            if elapsed < 60:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Повторная отправка возможна через {int(60 - elapsed)} сек",
                )
        code = secrets.token_hex(3)
        user.email_confirm_code = code
        user.email_confirm_sent_at = now
        try:
            send_email_confirmation_code(user.email, code)
        except Exception:
            pass
        await self.session.flush()
