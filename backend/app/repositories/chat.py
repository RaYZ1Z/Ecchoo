from __future__ import annotations

from collections.abc import Sequence
from typing import Iterable

from sqlalchemy import Select, delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models.chat import Chat, ChatMember
from app.models.message import Message
from app.repositories.base import BaseRepository


class ChatRepository(BaseRepository):
    def __init__(self, session: AsyncSession):
        super().__init__(session)

    async def get(self, chat_id: int) -> Chat | None:
        query = (
            select(Chat)
            .options(joinedload(Chat.members))
            .where(Chat.id == chat_id)
        )
        result = await self.session.execute(query)
        return result.scalars().unique().one_or_none()

    async def get_for_user(self, user_id: int) -> list[Chat]:
        query = (
            select(Chat)
            .join(ChatMember)
            .where(ChatMember.user_id == user_id)
            .options(joinedload(Chat.members))
            .order_by(Chat.created_at.desc())
        )
        result = await self.session.execute(query)
        return list(result.scalars().unique().all())

    async def create_private(self, member_ids: Iterable[int]) -> Chat:
        chat = Chat()
        self.session.add(chat)
        await self.session.flush()
        members = [ChatMember(chat_id=chat.id, user_id=user_id) for user_id in member_ids]
        self.session.add_all(members)
        await self.session.flush()
        return chat

    async def find_private_chat(self, user_ids: Sequence[int]) -> Chat | None:
        if len(user_ids) != 2:
            return None
        user_a, user_b = user_ids
        subquery: Select[int] = (
            select(ChatMember.chat_id)
            .where(ChatMember.user_id == user_a)
            .intersect(
                select(ChatMember.chat_id).where(ChatMember.user_id == user_b)
            )
        )
        query = select(Chat).where(Chat.id.in_(subquery))
        result = await self.session.execute(query)
        return result.scalar_one_or_none()

    async def is_member(self, chat_id: int, user_id: int) -> bool:
        query = select(ChatMember.id).where(
            ChatMember.chat_id == chat_id, ChatMember.user_id == user_id
        )
        result = await self.session.execute(query)
        return result.scalar_one_or_none() is not None

    async def add_member(self, chat_id: int, user_id: int) -> ChatMember:
        member = ChatMember(chat_id=chat_id, user_id=user_id)
        self.session.add(member)
        await self.session.flush()
        return member

    async def remove_member(self, chat_id: int, user_id: int) -> None:
        await self.session.execute(
            delete(ChatMember).where(ChatMember.chat_id == chat_id, ChatMember.user_id == user_id)
        )

    async def get_chat_members(self, chat_id: int) -> list[int]:
        result = await self.session.execute(
            select(ChatMember.user_id).where(ChatMember.chat_id == chat_id)
        )
        return list(result.scalars().all())

    async def get_last_message(self, chat_id: int) -> Message | None:
        result = await self.session.execute(
            select(Message)
            .where(Message.chat_id == chat_id)
            .options(joinedload(Message.statuses))
            .order_by(Message.created_at.desc())
            .limit(1)
        )
        return result.scalars().unique().first()
