from __future__ import annotations

from datetime import datetime, timezone

from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.repositories.user import UserRepository


class StatusService:
    def __init__(self, redis: Redis, session: AsyncSession):
        self.redis = redis
        self.session = session
        self.user_repo = UserRepository(session)

    def _online_key(self, user_id: int) -> str:
        return f"{settings.redis_online_key}:{user_id}"

    def _last_seen_key(self, user_id: int) -> str:
        return f"{settings.redis_last_seen_key}:{user_id}"

    async def set_online(self, user_id: int) -> None:
        await self.redis.set(self._online_key(user_id), "1", ex=120)

    async def set_offline(self, user_id: int) -> None:
        await self.redis.delete(self._online_key(user_id))
        now = datetime.now(timezone.utc)
        await self.redis.set(self._last_seen_key(user_id), now.isoformat(), ex=3600 * 24)
        await self.user_repo.update_last_seen(user_id, now)

    async def is_online(self, user_id: int) -> bool:
        return bool(await self.redis.exists(self._online_key(user_id)))

    async def get_last_seen(self, user_id: int) -> datetime | None:
        last_seen_str = await self.redis.get(self._last_seen_key(user_id))
        if last_seen_str:
            return datetime.fromisoformat(last_seen_str)
        user = await self.user_repo.get_by_id(user_id)
        return user.last_seen if user else None

    async def get_status(self, user_id: int) -> tuple[bool, datetime | None]:
        online = await self.is_online(user_id)
        last_seen = await self.get_last_seen(user_id)
        return online, last_seen
