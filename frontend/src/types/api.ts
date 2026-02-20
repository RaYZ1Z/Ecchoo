export type MessageDeliveryStatus = "sent" | "delivered" | "read";

export interface UserPublic {
  id: number;
  username: string;
  bio?: string | null;
  avatar_url?: string | null;
  created_at: string;
  last_seen?: string | null;
  online: boolean;
}

export interface UserProfile extends UserPublic {
  email: string;
}

export interface MessageStatus {
  user_id: number;
  status: MessageDeliveryStatus;
  updated_at: string;
}

export interface MessageWithStatus {
  id: number;
  chat_id: number;
  sender_id: number;
  content: string;
  created_at: string;
  statuses: MessageStatus[];
}

export interface MessagePagination {
  items: MessageWithStatus[];
  next_cursor?: number | null;
}

export interface ChatSummary {
  id: number;
  created_at: string;
  members: UserPublic[];
  last_message?: MessageWithStatus | null;
  unread_count: number;
}

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  refresh_expires_in: number;
  user_id: number;
  issued_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  refresh_expires_in: number;
}

export interface UnreadCountResponse {
  unread_total: number;
  per_chat: Record<number, number>;
}

export interface ChatEventMessage {
  type: "message";
  chat_id: number;
  message: MessageWithStatus;
}

export interface ChatEventStatus {
  type: "status";
  status: MessageDeliveryStatus;
  chat_id: number;
  message_ids: number[];
  user_id?: number;
  user_ids?: number[];
}

export interface PresenceEvent {
  type: "presence";
  user_id: number;
  status: "online" | "offline";
}

export type CallState = "idle" | "calling" | "ringing" | "connected" | "ended";

export interface CallInitiatedEvent {
  type: "call:initiated";
  call_id: string;
}

export interface CallIncomingEvent {
  type: "call:incoming";
  call_id: string;
  chat_id: number;
  caller_id: number;
  caller_username: string;
  with_video: boolean;
}

export interface CallAcceptEvent {
  type: "call:accept";
  call_id: string;
  chat_id: number;
}

export interface CallRejectEvent {
  type: "call:reject";
  call_id: string;
  chat_id: number;
  reason?: string;
}

export interface CallEndEvent {
  type: "call:end";
  call_id: string;
  chat_id: number;
}

export interface WebRTCOfferEvent {
  type: "webrtc:offer";
  call_id: string;
  chat_id: number;
  target_user_id: number;
  sdp: RTCSessionDescriptionInit;
}

export interface WebRTCAnswerEvent {
  type: "webrtc:answer";
  call_id: string;
  chat_id: number;
  target_user_id: number;
  sdp: RTCSessionDescriptionInit;
}

export interface WebRTCIceCandidateEvent {
  type: "webrtc:ice-candidate";
  call_id: string;
  chat_id: number;
  target_user_id: number;
  candidate: RTCIceCandidateInit | null;
}

export interface CallErrorEvent {
  type: "error";
  message: string;
  status?: number;
}

export type CallEvent =
  | CallInitiatedEvent
  | CallIncomingEvent
  | CallAcceptEvent
  | CallRejectEvent
  | CallEndEvent
  | WebRTCOfferEvent
  | WebRTCAnswerEvent
  | WebRTCIceCandidateEvent
  | CallErrorEvent;

export type SocketEvent =
  | ChatEventMessage
  | ChatEventStatus
  | PresenceEvent
  | CallEvent;
