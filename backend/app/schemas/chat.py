from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.schemas.message import MessageWithStatus
from app.schemas.user import UserPublic


class ChatCreate(BaseModel):
    participant_id: int | None = None
    participant_username: str | None = None

    @model_validator(mode="after")
    def ensure_participant(self) -> "ChatCreate":
        if self.participant_id is None and not self.participant_username:
            raise ValueError("Participant id or username is required")
        return self


class ChatSummary(BaseModel):
    id: int
    created_at: datetime
    members: list[UserPublic] = Field(default_factory=list)
    last_message: MessageWithStatus | None = None
    unread_count: int = 0

    class Config:
        from_attributes = True


class ChatDetail(ChatSummary):
    messages: list[MessageWithStatus] = Field(default_factory=list)
