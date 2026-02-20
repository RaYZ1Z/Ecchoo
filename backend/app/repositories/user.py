from __future__ import annotations

from datetime import datetime
from typing import Sequence

from sqlalchemy import select, update
from sqlalchemy.exc import NoResultFound
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.repositories.base import BaseRepository
from app.schemas.user import UserCreate, UserUpdate


class UserRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session)

    async def get_by_id(self, user_id: int) -> User | None:
        result = await self.session.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def get_by_email(self, email: str) -> User | None:
        result = await self.session.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

    async def get_by_username(self, username: str) -> User | None:
        result = await self.session.execute(select(User).where(User.username == username))
        return result.scalar_one_or_none()

    async def list_by_ids(self, user_ids: Sequence[int]) -> list[User]:
        result = await self.session.execute(select(User).where(User.id.in_(user_ids)))
        return list(result.scalars().all())

    async def search(self, query: str, limit: int = 10) -> list[User]:
        like_query = f"%{query.lower()}%"
        result = await self.session.execute(
            select(User)
            .where(User.username.ilike(like_query))
            .order_by(User.username.asc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def create(self, user_in: UserCreate, password_hash: str) -> User:
        user = User(
            username=user_in.username,
            email=user_in.email,
            password_hash=password_hash,
        )
        self.session.add(user)
        await self.session.flush()
        return user

    async def update_profile(self, user: User, data: UserUpdate) -> User:
        if data.username is not None:
            user.username = data.username
        if data.bio is not None:
            user.bio = data.bio
        await self.session.flush()
        return user

    async def update_avatar(self, user: User, avatar_url: str) -> User:
        user.avatar_url = avatar_url
        await self.session.flush()
        return user

    async def update_last_seen(self, user_id: int, last_seen: datetime) -> None:
        await self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(last_seen=last_seen)
        )

    async def ensure_exists(self, user_id: int) -> User:
        user = await self.get_by_id(user_id)
        if not user:
            raise NoResultFound(f"User {user_id} not found")
        return user
