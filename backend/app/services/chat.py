from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.chat import ChatRepository
from app.repositories.message import MessageRepository
from app.repositories.user import UserRepository
from app.schemas import ChatCreate, ChatSummary, UserPublic
from app.services.message import MessageService
from app.services.status import StatusService


class ChatService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.chat_repo = ChatRepository(session)
        self.user_repo = UserRepository(session)
        self.message_repo = MessageRepository(session)
        self.message_service = MessageService(session)

    async def create_private_chat(self, creator_id: int, payload: ChatCreate) -> ChatSummary:
        target_id: int | None = payload.participant_id
        if payload.participant_username:
            user = await self.user_repo.get_by_username(payload.participant_username)
            if not user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
            target_id = user.id
        if target_id is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Participant is required")
        if creator_id == target_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot chat with yourself")
        participant = await self.user_repo.get_by_id(target_id)
        if not participant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participant not found")
        existing = await self.chat_repo.find_private_chat([creator_id, target_id])
        chat = existing or await self.chat_repo.create_private([creator_id, target_id])
        full_chat = await self.chat_repo.get(chat.id)
        members_public = [
            UserPublic(
                id=member.id,
                username=member.username,
                bio=member.bio,
                avatar_url=member.avatar_url,
                created_at=member.created_at,
                last_seen=member.last_seen,
                online=False,
            )
            for member in full_chat.members
        ]
        last_message = await self.chat_repo.get_last_message(full_chat.id)
        last_message_schema = self.message_service.to_schema(last_message) if last_message else None
        return ChatSummary(
            id=full_chat.id,
            created_at=full_chat.created_at,
            members=members_public,
            last_message=last_message_schema,
            unread_count=0,
        )

    async def list_chats(self, user_id: int, status_service: StatusService) -> list[ChatSummary]:
        chats = await self.chat_repo.get_for_user(user_id)
        unread_map = await self.message_repo.get_unread_counts(user_id)
        summaries: list[ChatSummary] = []
        for chat in chats:
            members_public: list[UserPublic] = []
            for member in chat.members:
                online, last_seen = await status_service.get_status(member.id)
                members_public.append(
                    UserPublic(
                        id=member.id,
                        username=member.username,
                        bio=member.bio,
                        avatar_url=member.avatar_url,
                        created_at=member.created_at,
                        last_seen=last_seen,
                        online=online,
                    )
                )
            last_message = await self.chat_repo.get_last_message(chat.id)
            last_message_schema = (
                self.message_service.to_schema(last_message) if last_message else None
            )
            summaries.append(
                ChatSummary(
                    id=chat.id,
                    created_at=chat.created_at,
                    members=members_public,
                    last_message=last_message_schema,
                    unread_count=unread_map.get(chat.id, 0),
                )
            )
        return summaries

    async def ensure_member(self, chat_id: int, user_id: int) -> None:
        if not await self.chat_repo.is_member(chat_id, user_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
