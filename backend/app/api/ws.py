from __future__ import annotations

import json
import logging

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect, status

from app.core.events import publish_event
from app.core.security import decode_token
from app.core.ws_manager import ConnectionManager
from app.db.session import AsyncSessionLocal
from app.repositories.user import UserRepository
from app.schemas import MarkReadRequest, MessageCreate
from app.services.chat import ChatService
from app.services.call_service import CallService
from app.services.message import MessageService
from app.services.status import StatusService
from app.websocket.call_manager import CallManager

router = APIRouter()
logger = logging.getLogger(__name__)


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    try:
        payload = decode_token(token)
    except ValueError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    if payload.get("type") != "access":
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    user_id = int(payload.get("sub"))
    app = websocket.app
    manager: ConnectionManager = app.state.ws_manager
    redis = app.state.redis

    async with AsyncSessionLocal() as session:
        status_service = StatusService(redis, session)
        chat_service = ChatService(session)
        message_service = MessageService(session)

        await manager.connect(user_id, websocket)
        await status_service.set_online(user_id)
        await publish_event(app, {"type": "presence", "user_id": user_id, "status": "online"})

        try:
            while True:
                data = await websocket.receive_text()
                try:
                    payload = json.loads(data)
                except json.JSONDecodeError:
                    await websocket.send_text(json.dumps({"type": "error", "message": "invalid_json"}))
                    continue
                action = payload.get("action")
                try:
                    if action == "subscribe":
                        chat_id = int(payload.get("chat_id"))
                        await chat_service.ensure_member(chat_id, user_id)
                        await manager.subscribe(websocket, chat_id)
                        await websocket.send_text(json.dumps({"type": "subscribed", "chat_id": chat_id}))
                    elif action == "unsubscribe":
                        chat_id = int(payload.get("chat_id"))
                        await manager.unsubscribe(websocket, chat_id)
                        await websocket.send_text(json.dumps({"type": "unsubscribed", "chat_id": chat_id}))
                    elif action == "message":
                        chat_id = int(payload.get("chat_id"))
                        content = payload.get("content", "")
                        message_schema = await message_service.send_message(
                            user_id, MessageCreate(chat_id=chat_id, content=content)
                        )
                        await session.commit()
                        message_event = {
                            "type": "message",
                            "chat_id": chat_id,
                            "message": message_schema.model_dump(mode="json"),
                        }
                        await manager.broadcast_to_chat(chat_id, message_event)
                        await publish_event(app, message_event)

                        members = await chat_service.chat_repo.get_chat_members(chat_id)
                        delivered_to: list[int] = []
                        for member_id in members:
                            if member_id == user_id:
                                continue
                            if await status_service.is_online(member_id):
                                await message_service.mark_delivered([message_schema.id], member_id)
                                delivered_to.append(member_id)
                        if delivered_to:
                            await session.commit()
                            delivery_event = {
                                "type": "status",
                                "status": "delivered",
                                "chat_id": chat_id,
                                "message_ids": [message_schema.id],
                                "user_ids": delivered_to,
                            }
                            await manager.broadcast_to_chat(chat_id, delivery_event)
                            await publish_event(app, delivery_event)
                    elif action == "read":
                        chat_id = int(payload.get("chat_id"))
                        message_ids = payload.get("message_ids", [])
                        updated = await message_service.mark_read(
                            chat_id, user_id, MarkReadRequest(message_ids=message_ids)
                        )
                        if updated:
                            event = {
                                "type": "status",
                                "status": "read",
                                "chat_id": chat_id,
                                "message_ids": message_ids,
                                "user_id": user_id,
                            }
                            await manager.broadcast_to_chat(chat_id, event)
                            await publish_event(app, event)
                        await session.commit()
                    elif action == "ping":
                        await status_service.set_online(user_id)
                        await websocket.send_text(json.dumps({"type": "pong"}))
                    elif action == "call:initiate":
                        chat_id = int(payload.get("chat_id"))
                        with_video = bool(payload.get("with_video", False))
                        call_service = CallService(redis, session)
                        call_manager: CallManager = CallManager(redis)
                        callee_id = await call_service.get_chat_peer(chat_id, user_id)
                        if not callee_id:
                            await websocket.send_text(
                                json.dumps({"type": "error", "message": "invalid_chat"})
                            )
                            continue
                        try:
                            await call_service.check_call_rate_limit(user_id)
                            await call_service.ensure_can_call(chat_id, user_id, callee_id)
                        except HTTPException as exc:
                            await websocket.send_text(
                                json.dumps({
                                    "type": "error",
                                    "message": exc.detail if isinstance(exc.detail, str) else "call_failed",
                                    "status": exc.status_code,
                                })
                            )
                            continue
                        user_repo = UserRepository(session)
                        caller_user = await user_repo.get_by_id(user_id)
                        caller_username = caller_user.username if caller_user else ""
                        try:
                            session_obj = await call_manager.start_call(
                                chat_id=chat_id,
                                caller_id=user_id,
                                callee_id=callee_id,
                                with_video=with_video,
                                caller_username=caller_username,
                            )
                        except ValueError as e:
                            await websocket.send_text(
                                json.dumps({"type": "error", "message": str(e)})
                            )
                            continue
                        await call_manager.set_ringing(session_obj.call_id)
                        incoming_event = {
                            "type": "call:incoming",
                            "call_id": session_obj.call_id,
                            "chat_id": chat_id,
                            "caller_id": user_id,
                            "caller_username": caller_username,
                            "with_video": with_video,
                            "target_user_id": callee_id,
                        }
                        await manager.send_to_user(callee_id, incoming_event)
                        await publish_event(app, incoming_event)
                        await websocket.send_text(
                            json.dumps({"type": "call:initiated", "call_id": session_obj.call_id})
                        )
                    elif action == "call:accept":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        call_manager = CallManager(redis)
                        session_obj = await call_manager.accept_call(call_id, user_id)
                        if not session_obj:
                            # Might be a duplicate accept (already connected) — ignore silently
                            continue
                        accept_event = {
                            "type": "call:accept",
                            "call_id": call_id,
                            "chat_id": chat_id,
                            "target_user_id": session_obj.caller_id,
                        }
                        await manager.send_to_user(session_obj.caller_id, accept_event)
                        await publish_event(app, accept_event)
                    elif action == "call:reject":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        reason = payload.get("reason")
                        call_manager = CallManager(redis)
                        session_obj = await call_manager.reject_call(call_id, user_id)
                        if session_obj:
                            reject_event = {
                                "type": "call:reject",
                                "call_id": call_id,
                                "chat_id": chat_id,
                                "reason": reason,
                                "target_user_id": session_obj.caller_id,
                            }
                            await manager.send_to_user(session_obj.caller_id, reject_event)
                            await publish_event(app, reject_event)
                    elif action == "call:end":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        call_manager = CallManager(redis)
                        session_obj = await call_manager.end_call(call_id, user_id)
                        if session_obj:
                            peer_id = session_obj.peer_id(user_id)
                            if peer_id is not None:
                                end_event = {
                                    "type": "call:end",
                                    "call_id": call_id,
                                    "chat_id": chat_id,
                                    "target_user_id": peer_id,
                                }
                                await manager.send_to_user(peer_id, end_event)
                                await publish_event(app, end_event)
                    elif action == "webrtc:offer":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        target_user_id = int(payload.get("target_user_id"))
                        sdp = payload.get("sdp")
                        if not sdp:
                            await websocket.send_text(
                                json.dumps({"type": "error", "message": "missing_sdp"})
                            )
                            continue
                        offer_event = {
                            "type": "webrtc:offer",
                            "call_id": call_id,
                            "chat_id": chat_id,
                            "target_user_id": target_user_id,
                            "sdp": sdp,
                        }
                        try:
                            await manager.send_to_user(target_user_id, offer_event)
                            await publish_event(app, offer_event)
                        except Exception:
                            logger.exception("webrtc:offer delivery failed")
                    elif action == "webrtc:answer":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        target_user_id = int(payload.get("target_user_id"))
                        sdp = payload.get("sdp")
                        if not sdp:
                            await websocket.send_text(
                                json.dumps({"type": "error", "message": "missing_sdp"})
                            )
                            continue
                        answer_event = {
                            "type": "webrtc:answer",
                            "call_id": call_id,
                            "chat_id": chat_id,
                            "target_user_id": target_user_id,
                            "sdp": sdp,
                        }
                        try:
                            await manager.send_to_user(target_user_id, answer_event)
                            await publish_event(app, answer_event)
                        except Exception:
                            logger.exception("webrtc:answer delivery failed")
                    elif action == "webrtc:ice-candidate":
                        call_id = str(payload.get("call_id"))
                        chat_id = int(payload.get("chat_id"))
                        target_user_id = int(payload.get("target_user_id"))
                        candidate = payload.get("candidate")
                        ice_event = {
                            "type": "webrtc:ice-candidate",
                            "call_id": call_id,
                            "chat_id": chat_id,
                            "target_user_id": target_user_id,
                            "candidate": candidate,
                        }
                        try:
                            await manager.send_to_user(target_user_id, ice_event)
                            await publish_event(app, ice_event)
                        except Exception:
                            logger.exception("webrtc:ice-candidate delivery failed")
                    else:
                        await websocket.send_text(json.dumps({"type": "error", "message": "unknown_action"}))
                except HTTPException as exc:
                    await session.rollback()
                    await websocket.send_text(
                        json.dumps({"type": "error", "message": exc.detail, "status": exc.status_code})
                    )
                except Exception as exc:
                    await session.rollback()
                    logger.exception("WebSocket action failed")
                    await websocket.send_text(json.dumps({"type": "error", "message": "internal_error"}))
        except WebSocketDisconnect:
            pass
        finally:
            await manager.disconnect(websocket)
            await status_service.set_offline(user_id)
            await session.commit()
            await publish_event(app, {"type": "presence", "user_id": user_id, "status": "offline"})
