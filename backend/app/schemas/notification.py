from pydantic import BaseModel


class UnreadCountResponse(BaseModel):
    unread_total: int
    per_chat: dict[int, int]
