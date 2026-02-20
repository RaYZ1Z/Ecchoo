from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db_session, get_status_service
from app.models.user import User
from app.schemas import ChatCreate, ChatSummary
from app.services.chat import ChatService
from app.services.status import StatusService


router = APIRouter(prefix="/chats", tags=["chats"])


@router.get("/", response_model=list[ChatSummary])
async def list_chats(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> list[ChatSummary]:
    chat_service = ChatService(session)
    return await chat_service.list_chats(current_user.id, status_service)


@router.post("/", response_model=ChatSummary)
async def create_chat(
    payload: ChatCreate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> ChatSummary:
    chat_service = ChatService(session)
    chat = await chat_service.create_private_chat(current_user.id, payload)
    await session.commit()
    return chat


# Support clients that omit the trailing slash by registering equivalent routes.
router.add_api_route(
    "",
    list_chats,
    methods=["GET"],
    response_model=list[ChatSummary],
    include_in_schema=False,
)
router.add_api_route(
    "",
    create_chat,
    methods=["POST"],
    response_model=ChatSummary,
    include_in_schema=False,
)
