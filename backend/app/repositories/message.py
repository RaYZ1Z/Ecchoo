from __future__ import annotations

from collections.abc import Iterable
from typing import Sequence

from sqlalchemy import Select, delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.enums import MessageDeliveryStatus
from app.models.message import Message, MessageStatus
from app.repositories.base import BaseRepository


class MessageRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session)

    async def get_by_id(self, message_id: int) -> Message | None:
        result = await self.session.execute(
            select(Message)
            .options(joinedload(Message.statuses))
            .where(Message.id == message_id)
        )
        return result.scalars().unique().one_or_none()

    async def create(self, chat_id: int, sender_id: int, content: str) -> Message:
        message = Message(chat_id=chat_id, sender_id=sender_id, content=content)
        self.session.add(message)
        await self.session.flush()
        return message

    async def list_paginated(
        self,
        chat_id: int,
        limit: int,
        before_id: int | None = None,
    ) -> list[Message]:
        query: Select[Message] = (
            select(Message)
            .where(Message.chat_id == chat_id)
            .options(joinedload(Message.statuses))
            .order_by(Message.created_at.desc())
            .limit(limit)
        )
        if before_id is not None:
            query = query.where(Message.id < before_id)
        result = await self.session.execute(query)
        messages = list(result.scalars().unique().all())
        messages.reverse()
        return messages

    async def create_statuses(
        self, message_id: int, status_map: Iterable[tuple[int, MessageDeliveryStatus]]
    ) -> None:
        records = [
            MessageStatus(message_id=message_id, user_id=user_id, status=status)
            for user_id, status in status_map
        ]
        self.session.add_all(records)
        await self.session.flush()

    async def update_status(
        self, message_id: int, user_id: int, status: MessageDeliveryStatus
    ) -> MessageStatus | None:
        await self.session.execute(
            update(MessageStatus)
            .where(MessageStatus.message_id == message_id, MessageStatus.user_id == user_id)
            .values(status=status)
        )
        await self.session.flush()
        result = await self.session.execute(
            select(MessageStatus).where(
                MessageStatus.message_id == message_id,
                MessageStatus.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

    async def bulk_update_status(
        self,
        message_ids: Sequence[int],
        user_id: int,
        status: MessageDeliveryStatus,
    ) -> int:
        result = await self.session.execute(
            update(MessageStatus)
            .where(MessageStatus.message_id.in_(message_ids), MessageStatus.user_id == user_id)
            .values(status=status)
            .returning(MessageStatus.id)
        )
        await self.session.flush()
        return len(result.scalars().all())

    async def update_content(self, message_id: int, sender_id: int, content: str) -> Message | None:
        await self.session.execute(
            update(Message)
            .where(Message.id == message_id, Message.sender_id == sender_id)
            .values(content=content)
        )
        await self.session.flush()
        return await self.get_by_id(message_id)

    async def delete_message(self, message_id: int, sender_id: int) -> bool:
        result = await self.session.execute(
            delete(Message).where(Message.id == message_id, Message.sender_id == sender_id)
        )
        await self.session.flush()
        return result.rowcount > 0

    async def get_unread_counts(self, user_id: int) -> dict[int, int]:
        result = await self.session.execute(
            select(Message.chat_id, func.count(Message.id))
            .join(MessageStatus)
            .where(
                MessageStatus.user_id == user_id,
                Message.sender_id != user_id,
                MessageStatus.status != MessageDeliveryStatus.READ.value,
            )
            .group_by(Message.chat_id)
        )
        return {chat_id: count for chat_id, count in result.all()}
