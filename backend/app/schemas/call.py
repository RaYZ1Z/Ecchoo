"""Schemas for WebRTC call signaling."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class CallInitiatePayload(BaseModel):
    """Payload for call:initiate - caller starts a call."""

    chat_id: int
    with_video: bool = False


class CallIncomingPayload(BaseModel):
    """Sent to callee: call:incoming."""

    call_id: str
    chat_id: int
    caller_id: int
    caller_username: str
    with_video: bool


class CallAcceptPayload(BaseModel):
    """Payload for call:accept - callee accepts."""

    call_id: str
    chat_id: int


class CallRejectPayload(BaseModel):
    """Payload for call:reject - callee rejects."""

    call_id: str
    chat_id: int
    reason: str | None = None


class CallEndPayload(BaseModel):
    """Payload for call:end - either party ends the call."""

    call_id: str
    chat_id: int


class WebRTCOfferPayload(BaseModel):
    """Payload for webrtc:offer."""

    call_id: str
    chat_id: int
    target_user_id: int
    sdp: dict[str, Any]


class WebRTCAnswerPayload(BaseModel):
    """Payload for webrtc:answer."""

    call_id: str
    chat_id: int
    target_user_id: int
    sdp: dict[str, Any]


class WebRTCIceCandidatePayload(BaseModel):
    """Payload for webrtc:ice-candidate."""

    call_id: str
    chat_id: int
    target_user_id: int
    candidate: dict[str, Any] | None = Field(default=None)
