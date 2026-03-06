"""Call state manager backed by Redis so it works across multiple uvicorn workers."""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, asdict

from redis.asyncio import Redis

logger = logging.getLogger(__name__)

CALL_KEY_PREFIX = "echoo:call:"
CALL_TTL = 300  # auto-expire stale sessions after 5 min


@dataclass
class CallSession:
    """Single call session."""

    call_id: str
    chat_id: int
    caller_id: int
    callee_id: int
    with_video: bool
    state: str  # "calling" | "ringing" | "connected" | "ended"
    caller_username: str = ""

    def involves_user(self, user_id: int) -> bool:
        return user_id in (self.caller_id, self.callee_id)

    def peer_id(self, user_id: int) -> int | None:
        if user_id == self.caller_id:
            return self.callee_id
        if user_id == self.callee_id:
            return self.caller_id
        return None

    def to_json(self) -> str:
        return json.dumps(asdict(self))

    @classmethod
    def from_json(cls, raw: str | bytes) -> "CallSession":
        d = json.loads(raw)
        return cls(**d)


def _key(call_id: str) -> str:
    return f"{CALL_KEY_PREFIX}{call_id}"


def _call_id(chat_id: int, caller_id: int) -> str:
    return f"{chat_id}:{caller_id}"


class CallManager:
    """Redis-backed call state shared across workers."""

    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    async def _get(self, call_id: str) -> CallSession | None:
        raw = await self._redis.get(_key(call_id))
        if not raw:
            return None
        return CallSession.from_json(raw)

    async def _set(self, session: CallSession) -> None:
        await self._redis.set(_key(session.call_id), session.to_json(), ex=CALL_TTL)

    async def start_call(
        self,
        chat_id: int,
        caller_id: int,
        callee_id: int,
        with_video: bool,
        caller_username: str,
    ) -> CallSession:
        call_id = _call_id(chat_id, caller_id)
        existing = await self._get(call_id)
        if existing and existing.state not in ("ended",):
            existing.state = "ended"
            await self._set(existing)
            logger.info("Call replaced (previous session ended): %s", call_id)
        session = CallSession(
            call_id=call_id,
            chat_id=chat_id,
            caller_id=caller_id,
            callee_id=callee_id,
            with_video=with_video,
            state="calling",
            caller_username=caller_username,
        )
        await self._set(session)
        logger.info("Call started: %s", call_id)
        return session

    async def set_ringing(self, call_id: str) -> CallSession | None:
        session = await self._get(call_id)
        if not session or session.state != "calling":
            return None
        session.state = "ringing"
        await self._set(session)
        return session

    async def accept_call(self, call_id: str, user_id: int) -> CallSession | None:
        session = await self._get(call_id)
        if not session:
            logger.warning("accept_call: session not found for %s", call_id)
            return None
        if session.callee_id != user_id:
            logger.warning("accept_call: user %s is not callee (%s)", user_id, session.callee_id)
            return None
        if session.state == "connected":
            logger.info("accept_call: already connected %s (duplicate)", call_id)
            return session
        if session.state not in ("calling", "ringing"):
            logger.warning("accept_call: wrong state %s for %s", session.state, call_id)
            return None
        session.state = "connected"
        await self._set(session)
        logger.info("Call accepted: %s", call_id)
        return session

    async def reject_call(self, call_id: str, user_id: int) -> CallSession | None:
        session = await self._get(call_id)
        if not session:
            return None
        if session.callee_id != user_id:
            return None
        session.state = "ended"
        await self._set(session)
        logger.info("Call rejected: %s", call_id)
        return session

    async def end_call(self, call_id: str, user_id: int) -> CallSession | None:
        session = await self._get(call_id)
        if not session:
            return None
        if not session.involves_user(user_id):
            return None
        session.state = "ended"
        await self._set(session)
        logger.info("Call ended: %s by user %s", call_id, user_id)
        return session

    async def get_call(self, call_id: str) -> CallSession | None:
        return await self._get(call_id)
