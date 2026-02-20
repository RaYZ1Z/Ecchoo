from __future__ import annotations

import asyncio
import json
from collections import defaultdict
from typing import Any, DefaultDict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self._user_connections: DefaultDict[int, set[WebSocket]] = defaultdict(set)
        self._chat_subscribers: DefaultDict[int, set[WebSocket]] = defaultdict(set)
        self._websocket_users: dict[WebSocket, int] = {}
        self._websocket_chats: DefaultDict[WebSocket, set[int]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._user_connections[user_id].add(websocket)
            self._websocket_users[websocket] = user_id

    async def disconnect(self, websocket: WebSocket) -> int | None:
        async with self._lock:
            user_id = self._websocket_users.pop(websocket, None)
            if user_id is not None:
                self._user_connections[user_id].discard(websocket)
                if not self._user_connections[user_id]:
                    self._user_connections.pop(user_id, None)
            subscribed_chats = self._websocket_chats.pop(websocket, set())
            for chat_id in subscribed_chats:
                self._chat_subscribers[chat_id].discard(websocket)
                if not self._chat_subscribers[chat_id]:
                    self._chat_subscribers.pop(chat_id, None)
            return user_id

    async def subscribe(self, websocket: WebSocket, chat_id: int) -> None:
        async with self._lock:
            self._chat_subscribers[chat_id].add(websocket)
            self._websocket_chats[websocket].add(chat_id)

    async def unsubscribe(self, websocket: WebSocket, chat_id: int) -> None:
        async with self._lock:
            self._chat_subscribers[chat_id].discard(websocket)
            if not self._chat_subscribers[chat_id]:
                self._chat_subscribers.pop(chat_id, None)
            self._websocket_chats[websocket].discard(chat_id)

    async def broadcast_to_chat(self, chat_id: int, message: dict[str, Any]) -> None:
        subscribers = list(self._chat_subscribers.get(chat_id, []))
        payload = json.dumps(message)
        for websocket in subscribers:
            try:
                await websocket.send_text(payload)
            except Exception:
                await self.disconnect(websocket)

    async def send_to_user(self, user_id: int, message: dict[str, Any]) -> None:
        connections = list(self._user_connections.get(user_id, []))
        payload = json.dumps(message)
        for websocket in connections:
            try:
                await websocket.send_text(payload)
            except Exception:
                await self.disconnect(websocket)

    @property
    def active_users(self) -> list[int]:
        return list(self._user_connections.keys())


async def publish_event(redis, channel: str, message: dict[str, Any]) -> None:
    await redis.publish(channel, json.dumps(message))


async def parse_event(message: Any) -> dict[str, Any] | None:
    if not message:
        return None
    if isinstance(message, bytes):
        message = message.decode("utf-8")
    if isinstance(message, str):
        try:
            return json.loads(message)
        except json.JSONDecodeError:
            return None
    return None
