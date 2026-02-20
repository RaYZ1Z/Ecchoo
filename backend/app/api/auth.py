from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db_session
from app.schemas import (
    LoginResponse,
    LogoutRequest,
    RefreshTokenRequest,
    TokenPair,
    UserCreate,
    UserLogin,
)
from app.services.auth import AuthService


router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
async def register_user(
    payload: UserCreate,
    session: AsyncSession = Depends(get_db_session),
) -> LoginResponse:
    service = AuthService(session)
    user = await service.register(payload)
    tokens = await service.issue_tokens(user)
    await session.commit()
    return tokens


@router.post("/login", response_model=LoginResponse)
async def login_user(
    payload: UserLogin,
    session: AsyncSession = Depends(get_db_session),
) -> LoginResponse:
    service = AuthService(session)
    user = await service.authenticate(payload)
    tokens = await service.issue_tokens(user)
    await session.commit()
    return tokens


@router.post("/refresh", response_model=TokenPair)
async def refresh_token(
    payload: RefreshTokenRequest,
    session: AsyncSession = Depends(get_db_session),
) -> TokenPair:
    service = AuthService(session)
    tokens = await service.refresh(payload)
    await session.commit()
    return tokens


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
async def logout(
    payload: LogoutRequest,
    session: AsyncSession = Depends(get_db_session),
) -> None:
    service = AuthService(session)
    await service.logout(payload)
    await session.commit()
