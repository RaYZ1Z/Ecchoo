import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";

import { useAuth } from "./AuthContext";
import { useChatStore } from "../hooks/useChatStore";
import { getUserStatus } from "../services/api";
import { CallEvent, SocketEvent } from "../types/api";

interface SocketContextValue {
  connected: boolean;
  subscribeToChat: (chatId: number) => void;
  unsubscribeFromChat: (chatId: number) => void;
  sendMessage: (chatId: number, content: string) => void;
  markRead: (chatId: number, messageIds: number[]) => void;
  addCallEventListener: (fn: (event: CallEvent) => void) => void;
  removeCallEventListener: (fn: (event: CallEvent) => void) => void;
  sendCallInitiate: (chatId: number, withVideo: boolean) => void;
  sendCallAccept: (callId: string, chatId: number) => void;
  sendCallReject: (callId: string, chatId: number, reason?: string) => void;
  sendCallEnd: (callId: string, chatId: number) => void;
  sendWebRTCOffer: (callId: string, chatId: number, targetUserId: number, sdp: RTCSessionDescriptionInit) => void;
  sendWebRTCAnswer: (callId: string, chatId: number, targetUserId: number, sdp: RTCSessionDescriptionInit) => void;
  sendWebRTCIceCandidate: (callId: string, chatId: number, targetUserId: number, candidate: RTCIceCandidateInit | null) => void;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

const buildWebSocketUrl = (token: string): string => {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) {
    const separator = configured.includes("?") ? "&" : "?";
    return `${configured}${separator}token=${encodeURIComponent(token)}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.host}/ws?token=${encodeURIComponent(token)}`;
};

export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const { accessToken, isAuthenticated, user } = useAuth();
  const addMessage = useChatStore((state) => state.addMessage);
  const updateMessageStatus = useChatStore((state) => state.updateMessageStatus);
  const updateMemberStatus = useChatStore((state) => state.updateMemberStatus);

  const socketRef = useRef<WebSocket | null>(null);
  const pingInterval = useRef<number | null>(null);
  const subscribedChats = useRef<Set<number>>(new Set());
  const pendingSubscriptions = useRef<Set<number>>(new Set());
  const callListeners = useRef<Set<(event: CallEvent) => void>>(new Set());
  const [connected, setConnected] = useState(false);

  const cleanup = useCallback(() => {
    if (pingInterval.current) {
      window.clearInterval(pingInterval.current);
      pingInterval.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    setConnected(false);
  }, []);

  const handleEvent = useCallback(
    async (event: SocketEvent) => {
      if (!user) return;
      if (event.type === "message") {
        addMessage(event.chat_id, event.message, user.id);
      } else if (event.type === "status") {
        const actors = event.user_ids ?? (event.user_id ? [event.user_id] : []);
        updateMessageStatus(event.chat_id, event.message_ids, event.status, actors);
      } else if (event.type === "presence") {
        if (event.status === "offline") {
          const status = await getUserStatus(event.user_id).catch(() => null);
          updateMemberStatus(event.user_id, {
            online: false,
            last_seen: status?.last_seen ?? null
          });
        } else {
          updateMemberStatus(event.user_id, { online: true });
        }
      }
    },
    [addMessage, updateMessageStatus, updateMemberStatus, user]
  );

  const connect = useCallback(() => {
    if (!accessToken || !isAuthenticated) {
      cleanup();
      return;
    }
    const url = buildWebSocketUrl(accessToken);
    const socket = new WebSocket(url);
    socketRef.current = socket;

    socket.onopen = () => {
      setConnected(true);
      if (pingInterval.current) {
        window.clearInterval(pingInterval.current);
      }
      pingInterval.current = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ action: "ping" }));
        }
      }, 45_000);
      // resubscribe to chats
      subscribedChats.current.forEach((chatId) => {
        socket.send(JSON.stringify({ action: "subscribe", chat_id: chatId }));
      });
      pendingSubscriptions.current.forEach((chatId) => {
        socket.send(JSON.stringify({ action: "subscribe", chat_id: chatId }));
      });
      pendingSubscriptions.current.clear();
    };

    socket.onmessage = (message) => {
      try {
        const payload = JSON.parse(message.data) as SocketEvent;
        const type = payload.type as string;
        if (type?.startsWith("call:") || type?.startsWith("webrtc:") || type === "error") {
          callListeners.current.forEach((fn) => fn(payload as CallEvent));
        } else {
          void handleEvent(payload);
        }
      } catch (error) {
        console.error("Failed to parse WebSocket message", error);
      }
    };

    socket.onclose = () => {
      cleanup();
    };

    socket.onerror = () => {
      cleanup();
    };
  }, [accessToken, isAuthenticated, cleanup, handleEvent]);

  useEffect(() => {
    connect();
    return () => {
      cleanup();
    };
  }, [connect, cleanup]);

  const ensureConnection = () => {
    const socket = socketRef.current;
    return socket && socket.readyState === WebSocket.OPEN ? socket : null;
  };

  const subscribeToChat = useCallback((chatId: number) => {
    subscribedChats.current.add(chatId);
    const socket = ensureConnection();
    const payload = JSON.stringify({ action: "subscribe", chat_id: chatId });
    if (socket) {
      socket.send(payload);
    } else {
      pendingSubscriptions.current.add(chatId);
    }
  }, []);

  const unsubscribeFromChat = useCallback((chatId: number) => {
    subscribedChats.current.delete(chatId);
    pendingSubscriptions.current.delete(chatId);
    const socket = ensureConnection();
    if (socket) {
      socket.send(JSON.stringify({ action: "unsubscribe", chat_id: chatId }));
    }
  }, []);

  const sendMessage = useCallback((chatId: number, content: string) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "message", chat_id: chatId, content }));
  }, []);

  const markRead = useCallback((chatId: number, messageIds: number[]) => {
    if (!messageIds.length) return;
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "read", chat_id: chatId, message_ids: messageIds }));
  }, []);

  const addCallEventListener = useCallback((fn: (event: CallEvent) => void) => {
    callListeners.current.add(fn);
  }, []);

  const removeCallEventListener = useCallback((fn: (event: CallEvent) => void) => {
    callListeners.current.delete(fn);
  }, []);

  const sendCallInitiate = useCallback((chatId: number, withVideo: boolean) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "call:initiate", chat_id: chatId, with_video: withVideo }));
  }, []);

  const sendCallAccept = useCallback((callId: string, chatId: number) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "call:accept", call_id: callId, chat_id: chatId }));
  }, []);

  const sendCallReject = useCallback((callId: string, chatId: number, reason?: string) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "call:reject", call_id: callId, chat_id: chatId, reason }));
  }, []);

  const sendCallEnd = useCallback((callId: string, chatId: number) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({ action: "call:end", call_id: callId, chat_id: chatId }));
  }, []);

  const sendWebRTCOffer = useCallback((
    callId: string,
    chatId: number,
    targetUserId: number,
    sdp: RTCSessionDescriptionInit
  ) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({
      action: "webrtc:offer",
      call_id: callId,
      chat_id: chatId,
      target_user_id: targetUserId,
      sdp
    }));
  }, []);

  const sendWebRTCAnswer = useCallback((
    callId: string,
    chatId: number,
    targetUserId: number,
    sdp: RTCSessionDescriptionInit
  ) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({
      action: "webrtc:answer",
      call_id: callId,
      chat_id: chatId,
      target_user_id: targetUserId,
      sdp
    }));
  }, []);

  const sendWebRTCIceCandidate = useCallback((
    callId: string,
    chatId: number,
    targetUserId: number,
    candidate: RTCIceCandidateInit | null
  ) => {
    const socket = ensureConnection();
    if (!socket) return;
    socket.send(JSON.stringify({
      action: "webrtc:ice-candidate",
      call_id: callId,
      chat_id: chatId,
      target_user_id: targetUserId,
      candidate
    }));
  }, []);

  const value: SocketContextValue = {
    connected,
    subscribeToChat,
    unsubscribeFromChat,
    sendMessage,
    markRead,
    addCallEventListener,
    removeCallEventListener,
    sendCallInitiate,
    sendCallAccept,
    sendCallReject,
    sendCallEnd,
    sendWebRTCOffer,
    sendWebRTCAnswer,
    sendWebRTCIceCandidate
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = (): SocketContextValue => {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error("useSocket must be used within SocketProvider");
  }
  return ctx;
};
