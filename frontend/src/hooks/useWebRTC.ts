import { useCallback, useRef, useState } from "react";

const DEFAULT_STUN = "stun:stun.l.google.com:19302";

export interface UseWebRTCConfig {
  stunUrl?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

export function useWebRTC(config: UseWebRTCConfig = {}) {
  const {
    stunUrl = DEFAULT_STUN,
    turnUrl,
    turnUsername,
    turnCredential
  } = config;

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const iceCallbackRef = useRef<((c: RTCIceCandidateInit) => void) | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);

  const getIceServers = useCallback((): RTCIceServer[] => {
    const servers: RTCIceServer[] = [{ urls: stunUrl }];
    if (turnUrl && turnUsername && turnCredential) {
      servers.push({ urls: turnUrl, username: turnUsername, credential: turnCredential });
    }
    return servers;
  }, [stunUrl, turnUrl, turnUsername, turnCredential]);

  const ensurePC = useCallback(() => {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    pc.onicecandidate = (e) => {
      if (e.candidate) iceCallbackRef.current?.(e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      if (e.streams[0]) setRemoteStream(e.streams[0]);
    };
    pcRef.current = pc;
    return pc;
  }, [getIceServers]);

  const acquireMedia = useCallback(async (withVideo: boolean) => {
    if (localStreamRef.current) return localStreamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: withVideo ? { width: { ideal: 640 }, height: { ideal: 480 } } : false
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const attachTracks = useCallback((stream: MediaStream, pc: RTCPeerConnection) => {
    const senders = pc.getSenders();
    stream.getTracks().forEach((track) => {
      if (!senders.find((s) => s.track === track)) {
        pc.addTrack(track, stream);
      }
    });
  }, []);

  /** Caller: get media → create PC → create offer */
  const createOffer = useCallback(async (withVideo: boolean): Promise<RTCSessionDescriptionInit> => {
    const pc = ensurePC();
    const stream = await acquireMedia(withVideo);
    attachTracks(stream, pc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }, [ensurePC, acquireMedia, attachTracks]);

  /** Callee: get media → create PC → set remote offer → create answer */
  const handleOffer = useCallback(async (
    withVideo: boolean,
    remoteSdp: RTCSessionDescriptionInit
  ): Promise<RTCSessionDescriptionInit> => {
    const pc = ensurePC();
    const stream = await acquireMedia(withVideo);
    attachTracks(stream, pc);
    await pc.setRemoteDescription(new RTCSessionDescription(remoteSdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    for (const c of pendingCandidates.current) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    pendingCandidates.current = [];
    return answer;
  }, [ensurePC, acquireMedia, attachTracks]);

  /** Caller: set remote answer */
  const handleAnswer = useCallback(async (sdp: RTCSessionDescriptionInit) => {
    const pc = pcRef.current;
    if (!pc) return;
    if (pc.remoteDescription) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch (e) {
      console.warn("setRemoteDescription(answer) failed", e);
      return;
    }
    for (const c of pendingCandidates.current) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    pendingCandidates.current = [];
  }, []);

  const addIceCandidate = useCallback(async (candidate: RTCIceCandidateInit | null) => {
    if (!candidate) return;
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) {
      pendingCandidates.current.push(candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.warn("addIceCandidate failed", e);
    }
  }, []);

  const setOnIceCandidate = useCallback((cb: (c: RTCIceCandidateInit) => void) => {
    iceCallbackRef.current = cb;
  }, []);

  const muteAudio = useCallback(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = false; });
    setMuted(true);
  }, []);

  const unmuteAudio = useCallback(() => {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = true; });
    setMuted(false);
  }, []);

  const toggleVideo = useCallback(() => {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setVideoOff((v) => !v);
  }, []);

  const close = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    pendingCandidates.current = [];
    iceCallbackRef.current = null;
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setMuted(false);
    setVideoOff(false);
  }, []);

  return {
    localStream, remoteStream, muted, videoOff,
    createOffer, handleOffer, handleAnswer,
    addIceCandidate, setOnIceCandidate,
    muteAudio, unmuteAudio, toggleVideo, close
  };
}
