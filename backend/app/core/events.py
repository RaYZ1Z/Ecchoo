from __future__ import annotations

import asyncio
import json
from pathlib import Path
import contextlib
from typing import Any

from fastapi import FastAPI
from redis.asyncio import Redis

from app.core.config import settings
from app.core.ws_manager import ConnectionManager, parse_event
from app.db.session import close_redis, init_redis

CALL_EVENT_TYPES = (
    "call:incoming",
    "call:accept",
    "call:reject",
    "call:end",
    "webrtc:offer",
    "webrtc:answer",
    "webrtc:ice-candidate",
)


async def _listen_pubsub(app: FastAPI) -> None:
    redis: Redis = app.state.redis
    manager: ConnectionManager = app.state.ws_manager
    pubsub = redis.pubsub()
    await pubsub.subscribe(settings.redis_pubsub_channel)
    try:
        async for message in pubsub.listen():
            event = await parse_event(message.get("data"))
            if not event:
                continue
            if event.get("origin") == app.state.instance_id:
                continue
            event_type = event.get("type")
            if event_type == "message":
                await manager.broadcast_to_chat(event["chat_id"], event)
            elif event_type == "status":
                await manager.broadcast_to_chat(event["chat_id"], event)
            elif event_type == "presence":
                await manager.send_to_user(event["user_id"], event)
            elif event_type in CALL_EVENT_TYPES and "target_user_id" in event:
                await manager.send_to_user(event["target_user_id"], event)
    finally:
        await pubsub.close()


async def on_startup(app: FastAPI) -> None:
    (Path(settings.media_root) / settings.avatar_upload_dir).mkdir(parents=True, exist_ok=True)
    (Path(settings.media_root) / settings.file_upload_dir).mkdir(parents=True, exist_ok=True)
    (Path(settings.media_root) / settings.video_note_upload_dir).mkdir(parents=True, exist_ok=True)
    redis = await init_redis()
    app.state.redis = redis
    app.state.ws_manager = ConnectionManager()
    app.state.instance_id = hex(id(app))
    app.state.pubsub_task = asyncio.create_task(_listen_pubsub(app))


async def on_shutdown(app: FastAPI) -> None:
    task: asyncio.Task | None = getattr(app.state, "pubsub_task", None)
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
    await close_redis()


async def publish_event(app: FastAPI, message: dict[str, Any]) -> None:
    redis: Redis = app.state.redis
    payload = {**message, "origin": app.state.instance_id}
    await redis.publish(settings.redis_pubsub_channel, json.dumps(payload))
