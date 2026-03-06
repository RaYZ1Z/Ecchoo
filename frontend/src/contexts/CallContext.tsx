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
  const lastProcessedOfferCallIdRef = useRef<string | null>(null);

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

  const clearEndResetTimer = useCallback(() => {
    if (endResetTimer.current) {
      clearTimeout(endResetTimer.current);
      endResetTimer.current = null;
    }
  }, []);

  const resetCall = useCallback(() => {
    clearEndResetTimer();
    lastProcessedOfferCallIdRef.current = null;
    set("idle", null);
    setCallError(null);
    stopDurationTimer();
    rtcRef.current.close();
  }, [set, stopDurationTimer, clearEndResetTimer]);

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

    console.log(`[Call] event=${event.type} state=${state} info=${info?.callId ?? "none"}`);

    if (event.type === "call:initiated") {
      if (info) {
        const updated = { ...info, callId: event.call_id };
        infoRef.current = updated;
        setCallInfo(updated);
        console.log("[Call] call:initiated => callId set to", event.call_id);
      }
      return;
    }

    if (event.type === "error") {
      console.warn("[Call] error event:", event.message, "current state:", state);
      if (state === "idle") return;
      setCallError(event.message);
      if (state === "connected" || state === "ringing" || state === "ended") return;
      const terminalInitErrors = new Set([
        "user_offline",
        "call_rate_limit_exceeded",
        "invalid_chat",
        "call_already_exists",
        "call_failed"
      ]);
      if (!terminalInitErrors.has(event.message)) return;
      console.log("[Call] terminal error => reset to idle");
      stateRef.current = "idle";
      infoRef.current = null;
      setCallState("idle");
      setCallInfo(null);
      rtc.close();
      return;
    }

    if (event.type === "call:incoming") {
      if (state !== "idle") {
        console.log("[Call] call:incoming ignored, state =", state);
        return;
      }
      clearEndResetTimer();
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
      console.log("[Call] call:incoming => ringing");
      return;
    }

    if (event.type === "call:accept") {
      if (!info || !info.isInitiator || state !== "calling") {
        console.log("[Call] call:accept ignored, initiator=", info?.isInitiator, "state=", state);
        return;
      }
      clearEndResetTimer();
      const peerId = info.remoteUserId;
      const callId = info.callId || event.call_id;
      const chatId = info.chatId;

      console.log("[Call] call:accept => creating offer, callId=", callId);
      setupIceRelay(callId, chatId, peerId);

      rtc.createOffer(info.withVideo)
        .then((offer) => {
          sendWebRTCOffer(callId, chatId, peerId, offer);
          stateRef.current = "connected";
          setCallState("connected");
          startDurationTimer();
          console.log("[Call] offer sent => connected");
        })
        .catch((err) => {
          console.error("[Call] createOffer failed", err);
          setCallError("Не удалось начать звонок");
          resetCall();
        });
      return;
    }

    if (event.type === "call:reject") {
      console.log("[Call] call:reject => idle");
      stateRef.current = "idle";
      infoRef.current = null;
      setCallState("idle");
      setCallInfo(null);
      rtc.close();
      return;
    }

    if (event.type === "call:end") {
      const e = event as { call_id?: string; chat_id?: number };
      if (info && e.call_id && info.callId && e.call_id !== info.callId) {
        console.log("[Call] call:end ignored, wrong callId:", e.call_id, "vs", info.callId);
        return;
      }
      if (state !== "calling" && state !== "ringing" && state !== "connected") {
        console.log("[Call] call:end ignored, state =", state);
        return;
      }
      console.log("[Call] call:end => ended");
      stateRef.current = "ended";
      setCallState("ended");
      rtc.close();
      if (endResetTimer.current) clearTimeout(endResetTimer.current);
      endResetTimer.current = setTimeout(() => {
        console.log("[Call] endResetTimer => idle");
        resetCall();
      }, 1500);
      return;
    }

    if (event.type === "webrtc:offer") {
      const e = event as WebRTCOfferEvent;
      if (e.target_user_id !== uid || !info) {
        console.log("[Call] webrtc:offer ignored, target=", e.target_user_id, "uid=", uid, "info=", !!info);
        return;
      }
      if (!info.isInitiator && lastProcessedOfferCallIdRef.current === e.call_id) {
        console.log("[Call] webrtc:offer ignored, already processed callId=", e.call_id);
        return;
      }
      clearEndResetTimer();
      console.log("[Call] webrtc:offer => processing, withVideo=", info.withVideo);

      setupIceRelay(e.call_id, e.chat_id, info.remoteUserId);

      const runHandleOffer = () => {
        rtc.handleOffer(info.withVideo, e.sdp)
          .then((answer) => {
            lastProcessedOfferCallIdRef.current = e.call_id;
            setupIceRelay(e.call_id, e.chat_id, info.remoteUserId);
            sendWebRTCAnswer(e.call_id, e.chat_id, info.remoteUserId, answer);
            stateRef.current = "connected";
            setCallState("connected");
            startDurationTimer();
            console.log("[Call] answer sent => connected");
          })
          .catch((err) => {
            console.error("[Call] handleOffer FAILED:", err?.name, err?.message);
            const msg =
              err?.name === "NotReadableError"
                ? "Устройство занято. Закройте другие вкладки/браузеры, затем примите звонок снова."
                : err?.name === "NotAllowedError"
                  ? "Разрешите доступ к микрофону и камере в настройках браузера."
                  : err?.name === "NotFoundError"
                    ? "Микрофон или камера не найдены."
                    : `Не удалось принять звонок: ${err?.message || "unknown"}`;
            setCallError(msg);
            rtc.close();
          });
      };
      setTimeout(runHandleOffer, 0);
      return;
    }

    if (event.type === "webrtc:answer") {
      const e = event as WebRTCAnswerEvent;
      if (e.target_user_id !== uid) return;
      console.log("[Call] webrtc:answer => setting remote description");
      rtc.handleAnswer(e.sdp).catch((err) =>
        console.warn("[Call] handleAnswer failed", err)
      );
      return;
    }

    if (event.type === "webrtc:ice-candidate") {
      const e = event as WebRTCIceCandidateEvent;
      if (e.target_user_id !== uid) return;
      rtc.addIceCandidate(e.candidate).catch(() => {});
      return;
    }
  }, [setupIceRelay, sendWebRTCOffer, sendWebRTCAnswer, resetCall, startDurationTimer]);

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
      clearEndResetTimer();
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
    [set, sendCallInitiate, clearEndResetTimer]
  );

  const acceptCall = useCallback(() => {
    const info = infoRef.current;
    if (!info || stateRef.current !== "ringing") return;
    clearEndResetTimer();
    stateRef.current = "calling";
    setCallState("calling");
    sendCallAccept(info.callId, info.chatId);
  }, [sendCallAccept, clearEndResetTimer]);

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
