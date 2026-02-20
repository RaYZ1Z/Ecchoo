from __future__ import annotations

import uuid
from pathlib import Path

import aiofiles
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db_session, get_status_service
from app.core.config import settings
from app.models.user import User
from app.schemas import UnreadCountResponse, UserProfile, UserPublic, UserStatusResponse, UserUpdate
from app.services.message import MessageService
from app.services.status import StatusService
from app.services.user import UserService


router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserProfile)
async def get_me(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> UserProfile:
    service = UserService(session)
    profile = await service.get_profile(current_user.id, status_service)
    return profile


@router.put("/me", response_model=UserPublic)
async def update_me(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> UserPublic:
    service = UserService(session)
    updated = await service.update_profile(current_user.id, payload)
    await session.commit()
    online, last_seen = await status_service.get_status(current_user.id)
    updated.online = online
    updated.last_seen = last_seen
    return updated


@router.post("/me/avatar", response_model=UserPublic)
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> UserPublic:
    content_type = (file.content_type or "").lower()
    extension = (Path(file.filename or "").suffix or ".png").lower()
    image_extensions = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
    is_image = content_type.startswith("image/") or extension in image_extensions
    if not is_image:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only image uploads allowed")
    filename = f"{uuid.uuid4().hex}{extension}"
    media_path = Path(settings.media_root) / settings.avatar_upload_dir
    media_path.mkdir(parents=True, exist_ok=True)
    destination = media_path / filename
    async with aiofiles.open(destination, "wb") as buffer:
        while chunk := await file.read(1024 * 1024):
            await buffer.write(chunk)
    avatar_url = f"/media/{settings.avatar_upload_dir}/{filename}"
    service = UserService(session)
    updated = await service.update_avatar(current_user.id, avatar_url)
    await session.commit()
    online, last_seen = await status_service.get_status(current_user.id)
    updated.online = online
    updated.last_seen = last_seen
    return updated


@router.get("/search", response_model=list[UserPublic])
async def search_users(
    query: str = Query(..., min_length=1, max_length=50),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> list[UserPublic]:
    service = UserService(session)
    return await service.search(query, status_service)


@router.get("/{user_id}", response_model=UserPublic)
async def get_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
) -> UserPublic:
    service = UserService(session)
    user_public = await service.get_public(user_id, status_service)
    return user_public


@router.get("/me/unread", response_model=UnreadCountResponse)
async def get_unread_counts(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> UnreadCountResponse:
    message_service = MessageService(session)
    counts = await message_service.get_unread_counts(current_user.id)
    total = sum(counts.values())
    return UnreadCountResponse(unread_total=total, per_chat=counts)


@router.get("/{user_id}/status", response_model=UserStatusResponse)
async def get_user_status(
    user_id: int,
    session: AsyncSession = Depends(get_db_session),
    status_service: StatusService = Depends(get_status_service),
    current_user: User = Depends(get_current_user),
) -> UserStatusResponse:
    online, last_seen = await status_service.get_status(user_id)
    return UserStatusResponse(online=online, last_seen=last_seen)
