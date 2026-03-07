from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = Field(default="bearer")
    expires_in: int
    refresh_expires_in: int


class TokenPayload(BaseModel):
    sub: str
    exp: int
    iat: int
    jti: str | None = None


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str


class LoginResponse(TokenPair):
    user_id: int
    issued_at: datetime


class RegisterResponse(BaseModel):
    message: str = "confirmation_sent"
    email: str


class EmailConfirmRequest(BaseModel):
    email: str
    code: str


class ResendCodeRequest(BaseModel):
    email: str
