from __future__ import annotations

import json
from typing import Any, Iterable

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.enums import MessageDeliveryStatus
from app.repositories.chat import ChatRepository
from app.repositories.message import MessageRepository
from app.repositories.user import UserRepository
from app.schemas import (
    MarkReadRequest,
    MessageCreate,
    MessagePagination,
    MessageStatusOut,
    MessageWithStatus,
)
from app.utils.sanitizer import sanitize_message


class MessageService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.message_repo = MessageRepository(session)
        self.chat_repo = ChatRepository(session)
        self.user_repo = UserRepository(session)

    async def _ensure_membership(self, chat_id: int, user_id: int) -> None:
        if not await self.chat_repo.is_member(chat_id, user_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    def _is_voice_message(self, raw: str) -> tuple[bool, dict[str, Any] | None]:
        try:
            data = json.loads(raw)
            if isinstance(data, dict) and data.get("type") == "voice":
                return True, data
        except (json.JSONDecodeError, TypeError):
            pass
        return False, None

    def _is_file_message(self, raw: str) -> tuple[bool, dict[str, Any] | None]:
        try:
            data = json.loads(raw)
            if isinstance(data, dict) and data.get("type") == "file":
                return True, data
        except (json.JSONDecodeError, TypeError):
            pass
        return False, None

    async def send_message(self, user_id: int, payload: MessageCreate) -> MessageWithStatus:
        await self._ensure_membership(payload.chat_id, user_id)
        raw_content = payload.content.strip()
        if len(raw_content) == 0:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty message")

        is_file, file_data = self._is_file_message(raw_content)
        if is_file and file_data:
            if "url" not in file_data or not file_data.get("url"):
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid file message")
            if len(raw_content) > 2000:
                raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="File message too long")
            clean_content = raw_content
        else:
            is_voice, voice_data = self._is_voice_message(raw_content)
            if is_voice and voice_data:
                if "data" not in voice_data or not voice_data.get("data"):
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid voice message")
                if len(raw_content) > settings.voice_message_max_length:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail="Voice message too long",
                    )
                clean_content = raw_content
            else:
                if len(raw_content) > settings.message_max_length:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Message too long (max {settings.message_max_length} characters)",
                    )
                clean_content = sanitize_message(raw_content).strip()
                if not clean_content:
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty message")
        message = await self.message_repo.create(
            chat_id=payload.chat_id,
            sender_id=user_id,
            content=clean_content,
        )
        members = await self.chat_repo.get_chat_members(payload.chat_id)
        status_map: list[tuple[int, MessageDeliveryStatus]] = []
        for member_id in members:
            if member_id == user_id:
                status_map.append((member_id, MessageDeliveryStatus.SENT))
            else:
                status_map.append((member_id, MessageDeliveryStatus.SENT))
        await self.message_repo.create_statuses(message.id, status_map)
        stored = await self.message_repo.get_by_id(message.id) or message
        return self._to_schema(stored)

    async def list_messages(
        self, chat_id: int, user_id: int, limit: int = 50, before_id: int | None = None
    ) -> MessagePagination:
        await self._ensure_membership(chat_id, user_id)
        limit = max(1, min(limit, 100))
        messages = await self.message_repo.list_paginated(chat_id, limit, before_id)
        next_cursor = messages[0].id if messages and len(messages) == limit else None
        items = [self._to_schema(message) for message in messages]
        return MessagePagination(items=items, next_cursor=next_cursor)

    async def mark_delivered(self, message_ids: Iterable[int], user_id: int) -> None:
        if not message_ids:
            return
        await self.message_repo.bulk_update_status(
            message_ids=list(message_ids),
            user_id=user_id,
            status=MessageDeliveryStatus.DELIVERED,
        )

    async def mark_read(self, chat_id: int, user_id: int, payload: MarkReadRequest) -> int:
        await self._ensure_membership(chat_id, user_id)
        if not payload.message_ids:
            return 0
        updated = await self.message_repo.bulk_update_status(
            message_ids=payload.message_ids,
            user_id=user_id,
            status=MessageDeliveryStatus.READ,
        )
        return updated

    async def edit_message(
        self, chat_id: int, message_id: int, user_id: int, content: str
    ) -> MessageWithStatus | None:
        await self._ensure_membership(chat_id, user_id)
        raw = content.strip()
        if self._is_voice_message(raw)[0] or self._is_file_message(raw)[0]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot edit voice or file messages",
            )
        if not raw:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty message")
        if len(raw) > settings.message_max_length:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Message too long (max {settings.message_max_length} characters)",
            )
        clean = sanitize_message(raw).strip()
        if not clean:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Empty message")
        message = await self.message_repo.update_content(message_id, user_id, clean)
        if not message:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")
        return self._to_schema(message)

    async def delete_message(self, chat_id: int, message_id: int, user_id: int) -> bool:
        await self._ensure_membership(chat_id, user_id)
        return await self.message_repo.delete_message(message_id, user_id)

    async def get_unread_counts(self, user_id: int) -> dict[int, int]:
        return await self.message_repo.get_unread_counts(user_id)

    def _to_schema(self, message) -> MessageWithStatus:
        return self.to_schema(message)

    @staticmethod
    def to_schema(message) -> MessageWithStatus:
        statuses = [
            MessageStatusOut(
                user_id=status_obj.user_id,
                status=status_obj.status,
                updated_at=status_obj.updated_at,
            )
            for status_obj in getattr(message, "statuses", [])
        ]
        return MessageWithStatus(
            id=message.id,
            chat_id=message.chat_id,
            sender_id=message.sender_id,
            content=message.content,
            created_at=message.created_at,
            statuses=statuses,
        )
