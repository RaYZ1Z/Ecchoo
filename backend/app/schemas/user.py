from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, constr, model_validator


UsernameStr = constr(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")  # type: ignore[var-annotated]
MAX_PASSWORD_BYTES = 72
PasswordStr = constr(min_length=8, max_length=72)  # type: ignore[var-annotated]
BioStr = constr(max_length=500)  # type: ignore[var-annotated]


class UserBase(BaseModel):
    username: UsernameStr
    bio: BioStr | None = None
    avatar_url: str | None = None


class UserCreate(BaseModel):
    username: UsernameStr
    email: EmailStr
    password: PasswordStr

    @model_validator(mode="after")
    def validate_password_bytes(self) -> "UserCreate":
        if len(self.password.encode("utf-8")) > MAX_PASSWORD_BYTES:
            raise ValueError("Пароль не должен превышать 72 байта (UTF-8)")
        return self


class UserLogin(BaseModel):
    email: EmailStr
    password: str

    @model_validator(mode="after")
    def validate_password_bytes(self) -> "UserLogin":
        if len(self.password.encode("utf-8")) > MAX_PASSWORD_BYTES:
            raise ValueError("Пароль не должен превышать 72 байта (UTF-8)")
        return self


class UserUpdate(BaseModel):
    username: UsernameStr | None = None
    bio: BioStr | None = None


class UserPublic(BaseModel):
    id: int
    username: UsernameStr
    bio: BioStr | None = None
    avatar_url: str | None = None
    created_at: datetime
    last_seen: datetime | None = None
    online: bool = Field(default=False)

    class Config:
        from_attributes = True


class UserProfile(UserPublic):
    email: EmailStr


class UserStatusResponse(BaseModel):
    online: bool
    last_seen: datetime | None = None
