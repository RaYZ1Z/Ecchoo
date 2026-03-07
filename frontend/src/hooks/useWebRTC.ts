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
  const remoteStreamRef = useRef<MediaStream | null>(null);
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

  const createPC = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    pc.onicecandidate = (e) => {
      if (e.candidate) iceCallbackRef.current?.(e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      console.log("[WebRTC] ontrack fired, track kind:", e.track.kind, "streams:", e.streams.length);
      let stream = remoteStreamRef.current;
      if (e.streams[0]) {
        stream = e.streams[0];
      } else {
        if (!stream) stream = new MediaStream();
        if (!stream.getTracks().some((t) => t.id === e.track.id)) {
          stream.addTrack(e.track);
        }
      }
      remoteStreamRef.current = stream;
      setRemoteStream(stream);
    };
    pc.onconnectionstatechange = () => {
      console.log("[WebRTC] connectionState:", pc.connectionState);
    };
    pc.oniceconnectionstatechange = () => {
      console.log("[WebRTC] iceConnectionState:", pc.iceConnectionState);
    };
    pcRef.current = pc;
    return pc;
  }, [getIceServers]);

  const tryGetMedia = useCallback(async (withVideo: boolean): Promise<MediaStream | null> => {
    if (localStreamRef.current) return localStreamRef.current;

    // Try audio+video together first
    if (withVideo) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 640 }, height: { ideal: 480 } }
        });
        console.log("[WebRTC] got audio+video");
        localStreamRef.current = s;
        setLocalStream(s);
        return s;
      } catch (e) {
        console.warn("[WebRTC] audio+video failed:", (e as Error).name, (e as Error).message);
      }
    }

    // Try audio only
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      console.log("[WebRTC] got audio only");
      localStreamRef.current = s;
      setLocalStream(s);
      return s;
    } catch (e) {
      console.warn("[WebRTC] audio-only failed:", (e as Error).name, (e as Error).message);
    }

    console.warn("[WebRTC] no local media, receive-only mode");
    return null;
  }, []);

  const attachTracks = useCallback((stream: MediaStream, pc: RTCPeerConnection) => {
    const senders = pc.getSenders();
    stream.getTracks().forEach((track) => {
      if (!senders.find((s) => s.track === track)) {
        pc.addTrack(track, stream);
      }
    });
  }, []);

  const createOffer = useCallback(async (withVideo: boolean): Promise<RTCSessionDescriptionInit> => {
    const pc = createPC();
    const stream = await tryGetMedia(withVideo);
    if (stream) attachTracks(stream, pc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    console.log("[WebRTC] offer created");
    return offer;
  }, [createPC, tryGetMedia, attachTracks]);

  const handleOffer = useCallback(async (
    withVideo: boolean,
    remoteSdp: RTCSessionDescriptionInit
  ): Promise<RTCSessionDescriptionInit> => {
    const sdp: RTCSessionDescriptionInit =
      remoteSdp && typeof remoteSdp === "object" && "sdp" in remoteSdp
        ? { type: (remoteSdp as RTCSessionDescriptionInit).type || "offer", sdp: (remoteSdp as RTCSessionDescriptionInit).sdp }
        : { type: "offer", sdp: String(remoteSdp) };

    const pc = createPC();

    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    console.log("[WebRTC] remote description set, transceivers:", pc.getTransceivers().length);

    const stream = await tryGetMedia(withVideo);
    if (stream) {
      attachTracks(stream, pc);
    }

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    console.log("[WebRTC] answer created, local tracks:", stream?.getTracks().length ?? 0);

    for (const c of pendingCandidates.current) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    pendingCandidates.current = [];
    return answer;
  }, [createPC, tryGetMedia, attachTracks]);

  const handleAnswer = useCallback(async (sdp: RTCSessionDescriptionInit) => {
    const pc = pcRef.current;
    if (!pc) return;
    if (pc.remoteDescription) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      console.log("[WebRTC] answer set");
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
    const pc = pcRef.current;
    if (pc) {
      pc.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === "audio") sender.track.enabled = false;
      });
    }
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = false; });
    setMuted(true);
  }, []);

  const unmuteAudio = useCallback(() => {
    const pc = pcRef.current;
    if (pc) {
      pc.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === "audio") sender.track.enabled = true;
      });
    }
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
    remoteStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    pendingCandidates.current = [];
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
