from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field, conint, field_validator

from app.models.enums import MessageDeliveryStatus


class MessageCreate(BaseModel):
    chat_id: int
    content: str  # text or JSON voice: {"type":"voice","data":"data:audio/...;base64,...","duration":N}

    @field_validator("content")
    @classmethod
    def content_not_empty(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Content cannot be empty")
        return v


class MessageOut(BaseModel):
    id: int
    chat_id: int
    sender_id: int
    content: str
    created_at: datetime

    class Config:
        from_attributes = True


class MessageStatusOut(BaseModel):
    user_id: int
    status: MessageDeliveryStatus
    updated_at: datetime

    class Config:
        from_attributes = True


class MessageWithStatus(MessageOut):
    statuses: list[MessageStatusOut] = Field(default_factory=list)


class MessagePagination(BaseModel):
    items: list[MessageWithStatus]
    next_cursor: int | None = None


class MessageStatusUpdate(BaseModel):
    message_id: int
    status: MessageDeliveryStatus


class MarkReadRequest(BaseModel):
    message_ids: list[conint(gt=0)]  # type: ignore[var-annotated]
