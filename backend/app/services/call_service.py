"""Call service: chat membership, online check, rate limiting."""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from fastapi import HTTPException, status
from redis.asyncio import Redis

from app.core.config import settings
from app.repositories.chat import ChatRepository
from app.services.status import StatusService

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)

CALL_RATE_LIMIT_KEY = "echoo:call_rate"
CALL_RATE_LIMIT_WINDOW = 60  # seconds
CALL_RATE_LIMIT_MAX = 10  # initiations per window


class CallService:
    def __init__(self, redis: Redis, session: AsyncSession) -> None:
        self.redis = redis
        self.chat_repo = ChatRepository(session)
        self.status_service = StatusService(redis, session)

    async def ensure_can_call(self, chat_id: int, caller_id: int, callee_id: int) -> None:
        """Check chat membership and that callee is in chat and is online. Raises HTTPException."""
        is_member = await self.chat_repo.is_member(chat_id, caller_id)
        if not is_member:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        members = await self.chat_repo.get_chat_members(chat_id)
        if callee_id not in members or callee_id == caller_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid callee")
        online = await self.status_service.is_online(callee_id)
        if not online:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="user_offline",
            )

    async def check_call_rate_limit(self, user_id: int) -> None:
        """Increment and check rate limit for call initiations. Raises if over limit."""
        key = f"{CALL_RATE_LIMIT_KEY}:{user_id}"
        pipe = self.redis.pipeline()
        pipe.incr(key)
        pipe.expire(key, CALL_RATE_LIMIT_WINDOW)
        results = await pipe.execute()
        count = results[0]
        if count > CALL_RATE_LIMIT_MAX:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="call_rate_limit_exceeded",
            )

    async def get_chat_peer(self, chat_id: int, user_id: int) -> int | None:
        """Return the other member's user id in a 1-to-1 chat, or None."""
        members = await self.chat_repo.get_chat_members(chat_id)
        for mid in members:
            if mid != user_id:
                return mid
        return None
