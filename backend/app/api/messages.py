from __future__ import annotations

import base64
import json
import uuid
from pathlib import Path

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db_session
from app.core.config import settings
from app.core.events import publish_event
from app.core.ws_manager import ConnectionManager
from app.models.user import User
from app.repositories.chat import ChatRepository
from app.schemas import MarkReadRequest, MessageCreate, MessagePagination, MessageWithStatus
from app.services.message import MessageService
from app.services.status import StatusService


router = APIRouter(prefix="/chats", tags=["messages"])


@router.get("/{chat_id}/messages", response_model=MessagePagination)
async def get_chat_messages(
    chat_id: int,
    limit: int = Query(default=50, ge=1, le=100),
    before_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MessagePagination:
    message_service = MessageService(session)
    return await message_service.list_messages(chat_id, current_user.id, limit, before_id)


@router.post("/{chat_id}/messages/read")
async def mark_messages_read(
    chat_id: int,
    payload: MarkReadRequest,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, int]:
    message_service = MessageService(session)
    updated = await message_service.mark_read(chat_id, current_user.id, payload)
    await session.commit()
    return {"updated": updated}


@router.patch("/{chat_id}/messages/{message_id}")
async def edit_message(
    chat_id: int,
    message_id: int,
    payload: dict[str, str],
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
):
    message_service = MessageService(session)
    content = payload.get("content", "").strip()
    if not content:
        raise HTTPException(status_code=422, detail="Empty message")
    updated = await message_service.edit_message(chat_id, message_id, current_user.id, content)
    await session.commit()
    return updated


@router.post("/{chat_id}/messages/voice", response_model=MessageWithStatus)
async def send_voice_message(
    chat_id: int,
    request: Request,
    file: UploadFile = File(...),
    duration: int = Form(0),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
):
    if not file.content_type or not file.content_type.startswith("audio/"):
        raise HTTPException(status_code=422, detail="Invalid audio file")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="Empty audio file")
    b64 = base64.b64encode(data).decode("ascii")
    mime = file.content_type or "audio/webm"
    data_url = f"data:{mime};base64,{b64}"
    content = json.dumps({"type": "voice", "data": data_url, "duration": duration})
    message_service = MessageService(session)
    chat_repo = ChatRepository(session)
    status_service = StatusService(request.app.state.redis, session)
    payload = MessageCreate(chat_id=chat_id, content=content)
    message_schema = await message_service.send_message(current_user.id, payload)
    await session.commit()

    manager: ConnectionManager = request.app.state.ws_manager
    message_event = {
        "type": "message",
        "chat_id": chat_id,
        "message": message_schema.model_dump(mode="json"),
    }
    await manager.broadcast_to_chat(chat_id, message_event)
    await publish_event(request.app, message_event)

    members = await chat_repo.get_chat_members(chat_id)
    delivered_to = [m for m in members if m != current_user.id and await status_service.is_online(m)]
    if delivered_to:
        for member_id in delivered_to:
            await message_service.mark_delivered([message_schema.id], member_id)
        await session.commit()
        delivery_event = {
            "type": "status",
            "status": "delivered",
            "chat_id": chat_id,
            "message_ids": [message_schema.id],
            "user_ids": delivered_to,
        }
        await manager.broadcast_to_chat(chat_id, delivery_event)
        await publish_event(request.app, delivery_event)

    return message_schema


@router.post("/{chat_id}/messages/video_note/upload", response_model=MessageWithStatus)
async def send_video_note_message(
    chat_id: int,
    request: Request,
    file: UploadFile = File(...),
    duration: int = Form(0),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
):
    filename_lower = (file.filename or "").lower()
    is_video = (
        (file.content_type and file.content_type.startswith("video/"))
        or filename_lower.endswith(".webm")
        or filename_lower.endswith(".mp4")
    )
    if not is_video:
        raise HTTPException(status_code=422, detail="Invalid video file")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="Empty video file")
    if len(data) > settings.video_note_max_size:
        raise HTTPException(
            status_code=422,
            detail=f"Video note too large (max {settings.video_note_max_size // (1024 * 1024)} MB)",
        )
    ext = Path(file.filename or "").suffix or ".webm"
    if ext and not ext.startswith("."):
        ext = f".{ext}"
    filename = f"{uuid.uuid4().hex}{ext}"
    media_path = Path(settings.media_root) / settings.video_note_upload_dir
    media_path.mkdir(parents=True, exist_ok=True)
    destination = media_path / filename
    async with aiofiles.open(destination, "wb") as buffer:
        await buffer.write(data)
    url = f"/media/{settings.video_note_upload_dir}/{filename}"
    content = json.dumps({"type": "video_note", "url": url, "duration": max(0, duration)})
    message_service = MessageService(session)
    chat_repo = ChatRepository(session)
    status_service = StatusService(request.app.state.redis, session)
    payload = MessageCreate(chat_id=chat_id, content=content)
    message_schema = await message_service.send_message(current_user.id, payload)
    await session.commit()

    manager: ConnectionManager = request.app.state.ws_manager
    message_event = {
        "type": "message",
        "chat_id": chat_id,
        "message": message_schema.model_dump(mode="json"),
    }
    await manager.broadcast_to_chat(chat_id, message_event)
    await publish_event(request.app, message_event)

    members = await chat_repo.get_chat_members(chat_id)
    delivered_to = [m for m in members if m != current_user.id and await status_service.is_online(m)]
    if delivered_to:
        for member_id in delivered_to:
            await message_service.mark_delivered([message_schema.id], member_id)
        await session.commit()
        delivery_event = {
            "type": "status",
            "status": "delivered",
            "chat_id": chat_id,
            "message_ids": [message_schema.id],
            "user_ids": delivered_to,
        }
        await manager.broadcast_to_chat(chat_id, delivery_event)
        await publish_event(request.app, delivery_event)

    return message_schema


@router.post("/{chat_id}/messages/file", response_model=MessageWithStatus)
async def send_file_message(
    chat_id: int,
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
):
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="Empty file")
    if len(data) > settings.file_max_size:
        raise HTTPException(
            status_code=422,
            detail=f"File too large (max {settings.file_max_size // (1024 * 1024)} MB)",
        )
    ext = Path(file.filename or "").suffix or ""
    if ext and not ext.startswith("."):
        ext = f".{ext}"
    filename = f"{uuid.uuid4().hex}{ext}"
    media_path = Path(settings.media_root) / settings.file_upload_dir
    media_path.mkdir(parents=True, exist_ok=True)
    destination = media_path / filename
    async with aiofiles.open(destination, "wb") as buffer:
        await buffer.write(data)
    url = f"/media/{settings.file_upload_dir}/{filename}"
    original_name = file.filename or "file"
    mime = file.content_type or "application/octet-stream"
    content = json.dumps({
        "type": "file",
        "url": url,
        "filename": original_name,
        "size": len(data),
        "mime_type": mime,
    })
    message_service = MessageService(session)
    chat_repo = ChatRepository(session)
    status_service = StatusService(request.app.state.redis, session)
    payload = MessageCreate(chat_id=chat_id, content=content)
    message_schema = await message_service.send_message(current_user.id, payload)
    await session.commit()

    manager: ConnectionManager = request.app.state.ws_manager
    message_event = {
        "type": "message",
        "chat_id": chat_id,
        "message": message_schema.model_dump(mode="json"),
    }
    await manager.broadcast_to_chat(chat_id, message_event)
    await publish_event(request.app, message_event)

    members = await chat_repo.get_chat_members(chat_id)
    delivered_to = [m for m in members if m != current_user.id and await status_service.is_online(m)]
    if delivered_to:
        for member_id in delivered_to:
            await message_service.mark_delivered([message_schema.id], member_id)
        await session.commit()
        delivery_event = {
            "type": "status",
            "status": "delivered",
            "chat_id": chat_id,
            "message_ids": [message_schema.id],
            "user_ids": delivered_to,
        }
        await manager.broadcast_to_chat(chat_id, delivery_event)
        await publish_event(request.app, delivery_event)

    return message_schema


@router.delete("/{chat_id}/messages/{message_id}")
async def delete_message(
    chat_id: int,
    message_id: int,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, bool]:
    message_service = MessageService(session)
    deleted = await message_service.delete_message(chat_id, message_id, current_user.id)
    await session.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="Message not found")
    return {"deleted": True}

