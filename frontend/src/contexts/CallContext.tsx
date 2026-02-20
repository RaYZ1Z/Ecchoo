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
import { useSocket } from "./SocketContext";
import { useWebRTC } from "../hooks/useWebRTC";
import {
  CallState,
  CallEvent,
  CallIncomingEvent,
  WebRTCOfferEvent,
  WebRTCAnswerEvent,
  WebRTCIceCandidateEvent
} from "../types/api";

export interface CallInfo {
  callId: string;
  chatId: number;
  remoteUserId: number;
  remoteUsername: string;
  withVideo: boolean;
  isInitiator: boolean;
}

interface CallContextValue {
  callState: CallState;
  callInfo: CallInfo | null;
  callError: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  videoOff: boolean;
  callDuration: number;
  startCall: (chatId: number, peerUserId: number, withVideo: boolean) => void;
  acceptCall: () => void;
  rejectCall: () => void;
  endCall: () => void;
  muteAudio: () => void;
  unmuteAudio: () => void;
  toggleVideo: () => void;
  clearError: () => void;
}

const CallContext = createContext<CallContextValue | undefined>(undefined);

const webrtcConfig = {
  stunUrl: (import.meta.env.VITE_STUN_URL as string) || "stun:stun.l.google.com:19302",
  turnUrl: import.meta.env.VITE_TURN_URL as string | undefined,
  turnUsername: import.meta.env.VITE_TURN_USERNAME as string | undefined,
  turnCredential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined
};

export const CallProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const userId = user?.id ?? 0;
  const {
    addCallEventListener,
    removeCallEventListener,
    sendCallInitiate,
    sendCallAccept,
    sendCallReject,
    sendCallEnd,
    sendWebRTCOffer,
    sendWebRTCAnswer,
    sendWebRTCIceCandidate
  } = useSocket();

  const [callState, setCallState] = useState<CallState>("idle");
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [callDuration, setCallDuration] = useState(0);
  const durationTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const endResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const infoRef = useRef<CallInfo | null>(null);
  const stateRef = useRef<CallState>("idle");

  const set = useCallback((state: CallState, info: CallInfo | null) => {
    stateRef.current = state;
    infoRef.current = info;
    setCallState(state);
    setCallInfo(info);
  }, []);

  const webrtc = useWebRTC(webrtcConfig);
  const rtcRef = useRef(webrtc);
  rtcRef.current = webrtc;

  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const startDurationTimer = useCallback(() => {
    setCallDuration(0);
    if (durationTimer.current) clearInterval(durationTimer.current);
    durationTimer.current = setInterval(() => setCallDuration((d) => d + 1), 1000);
  }, []);

  const stopDurationTimer = useCallback(() => {
    if (durationTimer.current) {
      clearInterval(durationTimer.current);
      durationTimer.current = null;
    }
    setCallDuration(0);
  }, []);

  const resetCall = useCallback(() => {
    if (endResetTimer.current) {
      clearTimeout(endResetTimer.current);
      endResetTimer.current = null;
    }
    set("idle", null);
    setCallError(null);
    stopDurationTimer();
    rtcRef.current.close();
  }, [set, stopDurationTimer]);

  const sendIceRef = useRef<((c: RTCIceCandidateInit) => void) | null>(null);

  const setupIceRelay = useCallback((callId: string, chatId: number, peerId: number) => {
    sendIceRef.current = (candidate: RTCIceCandidateInit) => {
      sendWebRTCIceCandidate(callId, chatId, peerId, candidate);
    };
    rtcRef.current.setOnIceCandidate((c) => sendIceRef.current?.(c));
  }, [sendWebRTCIceCandidate]);

  const handleCallEvent = useCallback((event: CallEvent) => {
    const info = infoRef.current;
    const state = stateRef.current;
    const rtc = rtcRef.current;
    const uid = userIdRef.current;

    if (event.type === "call:initiated") {
      if (info) {
        const updated = { ...info, callId: event.call_id };
        infoRef.current = updated;
        setCallInfo(updated);
      }
      return;
    }

    if (event.type === "error") {
      if (state === "idle") return;
      if (state === "connected" || state === "ended") return;
      setCallError(event.message);
      stateRef.current = "idle";
      infoRef.current = null;
      setCallState("idle");
      setCallInfo(null);
      rtc.close();
      return;
    }

    if (event.type === "call:incoming") {
      if (state !== "idle") return;
      const e = event as CallIncomingEvent;
      const newInfo: CallInfo = {
        callId: e.call_id,
        chatId: e.chat_id,
        remoteUserId: e.caller_id,
        remoteUsername: e.caller_username,
        withVideo: e.with_video,
        isInitiator: false
      };
      infoRef.current = newInfo;
      stateRef.current = "ringing";
      setCallInfo(newInfo);
      setCallState("ringing");
      setCallError(null);
      return;
    }

    if (event.type === "call:accept") {
      if (!info || !info.isInitiator || state !== "calling") return;
      const peerId = info.remoteUserId;
      const callId = info.callId || event.call_id;
      const chatId = info.chatId;

      setupIceRelay(callId, chatId, peerId);

      rtc.createOffer(info.withVideo)
        .then((offer) => {
          sendWebRTCOffer(callId, chatId, peerId, offer);
          stateRef.current = "connected";
          setCallState("connected");
        })
        .catch((err) => {
          console.error("createOffer failed", err);
          setCallError("Не удалось начать звонок");
          resetCall();
        });
      return;
    }

    if (event.type === "call:reject") {
      stateRef.current = "idle";
      infoRef.current = null;
      setCallState("idle");
      setCallInfo(null);
      rtc.close();
      return;
    }

    if (event.type === "call:end") {
      const e = event as { call_id?: string; chat_id?: number };
      if (info && e.call_id && info.callId && e.call_id !== info.callId) return;
      if (state !== "calling" && state !== "ringing" && state !== "connected") return;
      stateRef.current = "ended";
      setCallState("ended");
      rtc.close();
      if (endResetTimer.current) clearTimeout(endResetTimer.current);
      endResetTimer.current = setTimeout(() => {
        resetCall();
      }, 1500);
      return;
    }

    if (event.type === "webrtc:offer") {
      const e = event as WebRTCOfferEvent;
      if (e.target_user_id !== uid || !info) return;

      setupIceRelay(e.call_id, e.chat_id, info.remoteUserId);

      rtc.handleOffer(info.withVideo, e.sdp)
        .then((answer) => {
          sendWebRTCAnswer(e.call_id, e.chat_id, info.remoteUserId, answer);
          stateRef.current = "connected";
          setCallState("connected");
        })
        .catch((err) => {
          console.error("handleOffer failed", err);
          setCallError("Не удалось принять звонок");
          resetCall();
        });
      return;
    }

    if (event.type === "webrtc:answer") {
      const e = event as WebRTCAnswerEvent;
      if (e.target_user_id !== uid) return;
      rtc.handleAnswer(e.sdp).catch((err) =>
        console.warn("handleAnswer failed", err)
      );
      return;
    }

    if (event.type === "webrtc:ice-candidate") {
      const e = event as WebRTCIceCandidateEvent;
      if (e.target_user_id !== uid) return;
      rtc.addIceCandidate(e.candidate).catch(() => {});
      return;
    }
  }, [setupIceRelay, sendWebRTCOffer, sendWebRTCAnswer, resetCall]);

  useEffect(() => {
    addCallEventListener(handleCallEvent);
    return () => removeCallEventListener(handleCallEvent);
  }, [addCallEventListener, removeCallEventListener, handleCallEvent]);

  useEffect(() => {
    if (callState === "connected" && !durationTimer.current) {
      startDurationTimer();
    } else if (callState !== "connected" && callState !== "calling") {
      stopDurationTimer();
    }
  }, [callState, startDurationTimer, stopDurationTimer]);

  const startCall = useCallback(
    (chatId: number, peerUserId: number, withVideo: boolean) => {
      setCallError(null);
      set("calling", {
        callId: "",
        chatId,
        remoteUserId: peerUserId,
        remoteUsername: "",
        withVideo,
        isInitiator: true
      });
      sendCallInitiate(chatId, withVideo);
    },
    [set, sendCallInitiate]
  );

  const acceptCall = useCallback(() => {
    const info = infoRef.current;
    if (!info || stateRef.current !== "ringing") return;
    stateRef.current = "connected";
    setCallState("connected");
    sendCallAccept(info.callId, info.chatId);
  }, [sendCallAccept]);

  const rejectCall = useCallback(() => {
    const info = infoRef.current;
    if (info) sendCallReject(info.callId, info.chatId);
    resetCall();
  }, [sendCallReject, resetCall]);

  const endCall = useCallback(() => {
    const info = infoRef.current;
    if (info) sendCallEnd(info.callId, info.chatId);
    set("ended", infoRef.current);
    rtcRef.current.close();
    stopDurationTimer();
    if (endResetTimer.current) clearTimeout(endResetTimer.current);
    endResetTimer.current = setTimeout(() => {
      resetCall();
    }, 1500);
  }, [sendCallEnd, set, stopDurationTimer, resetCall]);

  const clearError = useCallback(() => setCallError(null), []);

  const value: CallContextValue = {
    callState,
    callInfo,
    callError,
    localStream: webrtc.localStream,
    remoteStream: webrtc.remoteStream,
    muted: webrtc.muted,
    videoOff: webrtc.videoOff,
    callDuration,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    muteAudio: webrtc.muteAudio,
    unmuteAudio: webrtc.unmuteAudio,
    toggleVideo: webrtc.toggleVideo,
    clearError
  };

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
};

export const useCall = (): CallContextValue => {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within CallProvider");
  return ctx;
};
