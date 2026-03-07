import axios from "axios";

import {
  ChatSummary,
  LoginResponse,
  MessagePagination,
  MessageWithStatus,
  TokenPair,
  UnreadCountResponse,
  UserProfile,
  UserPublic
} from "../types/api";

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "") || "/api";

const deriveDefaultMediaBase = (baseUrl: string): string => {
  if (/^https?:\/\//i.test(baseUrl)) {
    const url = new URL(baseUrl);
    if (url.pathname.endsWith("/api")) {
      url.pathname = url.pathname.slice(0, -4) || "/";
    }
    return url.toString().replace(/\/+$/, "");
  }
  return "";
};

const RAW_MEDIA_URL = (import.meta.env.VITE_MEDIA_URL as string | undefined) ?? deriveDefaultMediaBase(API_BASE_URL);
export const MEDIA_BASE_URL = RAW_MEDIA_URL.replace(/\/+$/, "");

export const resolveMediaUrl = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }
  if (/^(data:|blob:|https?:\/\/)/i.test(value)) {
    return value;
  }
  const normalizedPath = value.startsWith("/") ? value : `/${value}`;
  if (MEDIA_BASE_URL) {
    return `${MEDIA_BASE_URL}${normalizedPath}`;
  }
  return normalizedPath;
};

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  timeout: 15000
});

let accessToken: string | null = null;

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

export const login = async (email: string, password: string): Promise<LoginResponse> => {
  const { data } = await api.post<LoginResponse>("/auth/login", { email, password });
  return data;
};

export interface RegisterResponse {
  message: string;
  email: string;
}

export const register = async (
  username: string,
  email: string,
  password: string
): Promise<RegisterResponse> => {
  const { data } = await api.post<RegisterResponse>("/auth/register", {
    username,
    email,
    password
  });
  return data;
};

export const confirmEmail = async (email: string, code: string): Promise<void> => {
  await api.post("/auth/confirm-email", { email, code });
};

export const resendConfirmationCode = async (email: string): Promise<void> => {
  await api.post("/auth/resend-confirmation-code", { email });
};

export const refreshToken = async (refreshTokenValue: string): Promise<TokenPair> => {
  const { data } = await api.post<TokenPair>("/auth/refresh", {
    refresh_token: refreshTokenValue
  });
  return data;
};

export const logout = async (refreshTokenValue: string): Promise<void> => {
  try {
    await api.post("/auth/logout", {
      refresh_token: refreshTokenValue
    });
  } catch {
    // ignore logout errors
  }
};

export const getProfile = async (): Promise<UserProfile> => {
  const { data } = await api.get<UserProfile>("/users/me");
  return data;
};

export const updateProfile = async (
  payload: Partial<Pick<UserProfile, "username" | "bio">>
): Promise<UserPublic> => {
  const { data } = await api.put<UserPublic>("/users/me", payload);
  return data;
};

export const uploadAvatar = async (file: File): Promise<UserPublic> => {
  const token = getAccessToken();
  if (!token) {
    throw new Error("Not authenticated");
  }
  const base = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${base}${API_BASE_URL}/users/me/avatar`;
  const formData = new FormData();
  formData.append("file", file, file.name);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: formData,
    signal: controller.signal
  });
  clearTimeout(timeout);

  const text = await res.text();
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    if (text) {
      try {
        const json = JSON.parse(text);
        if (json.detail) {
          detail = typeof json.detail === "string" ? json.detail : JSON.stringify(json.detail);
        }
      } catch {
        detail = text;
      }
    }
    throw new Error(detail);
  }
  return JSON.parse(text) as UserPublic;
};

export const getChats = async (): Promise<ChatSummary[]> => {
  const { data } = await api.get<ChatSummary[]>("/chats");
  return data;
};

export const createChat = async (payload: { participantId?: number; username?: string }): Promise<ChatSummary> => {
  const body: Record<string, unknown> = {};
  if (payload.participantId !== undefined) {
    body.participant_id = payload.participantId;
  }
  if (payload.username) {
    body.participant_username = payload.username;
  }
  const { data } = await api.post<ChatSummary>("/chats", body);
  return data;
};

export const searchUsers = async (query: string): Promise<UserPublic[]> => {
  const { data } = await api.get<UserPublic[]>("/users/search", { params: { query } });
  return data;
};

export const getMessages = async (
  chatId: number,
  params: { limit?: number; before_id?: number | null } = {}
): Promise<MessagePagination> => {
  const query = new URLSearchParams();
  if (params.limit) query.set("limit", String(params.limit));
  if (params.before_id) query.set("before_id", String(params.before_id));
  const { data } = await api.get<MessagePagination>(`/chats/${chatId}/messages`, {
    params
  });
  return data;
};

export const markMessagesRead = async (chatId: number, messageIds: number[]): Promise<void> => {
  if (messageIds.length === 0) return;
  await api.post(`/chats/${chatId}/messages/read`, {
    message_ids: messageIds
  });
};

export const editMessage = async (
  chatId: number,
  messageId: number,
  content: string
): Promise<MessageWithStatus> => {
  const { data } = await api.patch<MessageWithStatus>(
    `/chats/${chatId}/messages/${messageId}`,
    { content }
  );
  return data;
};

export const deleteMessage = async (chatId: number, messageId: number): Promise<void> => {
  await api.delete(`/chats/${chatId}/messages/${messageId}`);
};

export const sendFileMessage = async (
  chatId: number,
  file: File
): Promise<MessageWithStatus> => {
  const token = getAccessToken();
  if (!token) {
    throw new Error("Not authenticated");
  }
  const base = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${base}${API_BASE_URL}/chats/${chatId}/messages/file`;
  const formData = new FormData();
  formData.append("file", file, file.name);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: formData,
    signal: controller.signal
  });
  clearTimeout(timeout);

  const text = await res.text();
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    if (text) {
      try {
        const json = JSON.parse(text);
        if (json.detail) {
          detail = typeof json.detail === "string" ? json.detail : JSON.stringify(json.detail);
        }
      } catch {
        detail = text;
      }
    }
    throw new Error(detail);
  }
  return JSON.parse(text) as MessageWithStatus;
};

export const sendVoiceMessage = async (
  chatId: number,
  blob: Blob,
  durationSec: number
): Promise<MessageWithStatus> => {
  const formData = new FormData();
  formData.append("file", blob, "voice.webm");
  formData.append("duration", String(durationSec));
  const { data } = await api.post<MessageWithStatus>(
    `/chats/${chatId}/messages/voice`,
    formData,
    { timeout: 60000 }
  );
  return data;
};

export const sendVideoNoteMessage = async (
  chatId: number,
  blob: Blob,
  durationSec: number
): Promise<MessageWithStatus> => {
  const formData = new FormData();
  formData.append("file", blob, "video_note.webm");
  formData.append("duration", String(durationSec));
  const { data } = await api.post<MessageWithStatus>(
    `/chats/${chatId}/messages/video_note/upload`,
    formData,
    { timeout: 90000 }
  );
  return data;
};

export const getUnreadCounts = async (): Promise<UnreadCountResponse> => {
  const { data } = await api.get<UnreadCountResponse>("/users/me/unread");
  return data;
};

export const getUserStatus = async (userId: number): Promise<{ online: boolean; last_seen: string | null }> => {
  const { data } = await api.get<{ online: boolean; last_seen: string | null }>(`/users/${userId}/status`);
  return data;
};

