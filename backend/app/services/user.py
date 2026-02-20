from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.user import UserRepository
from app.schemas import UserProfile, UserPublic, UserUpdate
from app.services.status import StatusService


class UserService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.user_repo = UserRepository(session)

    async def get_profile(self, user_id: int, status_service: StatusService) -> UserProfile:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        online, last_seen = await status_service.get_status(user_id)
        return UserProfile(
            id=user.id,
            username=user.username,
            email=user.email,
            bio=user.bio,
            avatar_url=user.avatar_url,
            created_at=user.created_at,
            last_seen=last_seen,
            online=online,
        )

    async def get_public(self, user_id: int, status_service: StatusService) -> UserPublic:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        online, last_seen = await status_service.get_status(user_id)
        return UserPublic(
            id=user.id,
            username=user.username,
            bio=user.bio,
            avatar_url=user.avatar_url,
            created_at=user.created_at,
            last_seen=last_seen,
            online=online,
        )

    async def update_profile(self, user_id: int, data: UserUpdate) -> UserPublic:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        if data.username and data.username != user.username:
            existing = await self.user_repo.get_by_username(data.username)
            if existing and existing.id != user_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already taken",
                )
        user = await self.user_repo.update_profile(user, data)
        return UserPublic(
            id=user.id,
            username=user.username,
            bio=user.bio,
            avatar_url=user.avatar_url,
            created_at=user.created_at,
            last_seen=user.last_seen,
            online=False,  # caller should overwrite via status service if necessary
        )

    async def update_avatar(self, user_id: int, avatar_url: str) -> UserPublic:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        user = await self.user_repo.update_avatar(user, avatar_url)
        return UserPublic(
            id=user.id,
            username=user.username,
            bio=user.bio,
            avatar_url=user.avatar_url,
            created_at=user.created_at,
            last_seen=user.last_seen,
            online=False,
        )

    async def search(self, query: str, status_service: StatusService, limit: int = 10) -> list[UserPublic]:
        results = await self.user_repo.search(query, limit=limit)
        output: list[UserPublic] = []
        for user in results:
            online, last_seen = await status_service.get_status(user.id)
            output.append(
                UserPublic(
                    id=user.id,
                    username=user.username,
                    bio=user.bio,
                    avatar_url=user.avatar_url,
                    created_at=user.created_at,
                    last_seen=last_seen,
                    online=online,
                )
            )
        return output
