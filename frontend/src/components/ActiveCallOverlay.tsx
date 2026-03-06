import { useRef, useEffect, useCallback } from "react";
import { useCall } from "../contexts/CallContext";

const overlayStyles = `
@keyframes callFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes callSlideUp {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes callPulseAvatar {
  0%, 100% { transform: scale(1); opacity: 0.7; }
  50% { transform: scale(1.08); opacity: 1; }
}
`;

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function MicIcon({ off }: { off: boolean }) {
  if (off) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="1" y1="1" x2="23" y2="23" />
        <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
        <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2c0 .76-.13 1.49-.36 2.18" />
        <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="1" width="6" height="11" rx="3" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function VideoIcon({ off }: { off: boolean }) {
  if (off) {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="23 7 16 12 23 17 23 7" />
      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    </svg>
  );
}

function PhoneOffIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
      <line x1="23" y1="1" x2="1" y2="23" />
    </svg>
  );
}

export default function ActiveCallOverlay() {
  const {
    callState, callInfo,
    localStream, remoteStream,
    muted, videoOff, callDuration,
    endCall, muteAudio, unmuteAudio, toggleVideo
  } = useCall();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  const isVideo = callInfo?.withVideo ?? false;

  const attachRemoteAudio = useCallback((el: HTMLAudioElement | null) => {
    remoteAudioRef.current = el;
    if (el && remoteStream) {
      el.srcObject = remoteStream;
      el.volume = 1;
      el.play().catch(() => {});
    }
  }, [remoteStream]);

  useEffect(() => {
    if (!remoteStream) return;
    console.log("[CallOverlay] remoteStream updated, tracks:", remoteStream.getTracks().map(t => t.kind));
    if (isVideo && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.volume = 1;
      remoteVideoRef.current.play().catch(() => {});
    }
    if (!isVideo && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.volume = 1;
      remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream, isVideo]);

  if (callState !== "connected" && callState !== "calling") return null;
  const remoteName = callInfo?.remoteUsername ?? "Звонок";
  const initial = remoteName.charAt(0).toUpperCase();

  return (
    <>
      <style>{overlayStyles}</style>
      {/* Always-mounted audio element for remote sound (voice & video calls) */}
      <audio ref={attachRemoteAudio} autoPlay style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
      <div style={{
        position: "fixed", inset: 0, zIndex: 9998,
        background: "linear-gradient(180deg, #0f172a 0%, #1e293b 100%)",
        display: "flex", flexDirection: "column",
        animation: "callFadeIn 0.3s ease-out"
      }}>
        {/* Header */}
        <div style={{
          padding: "1rem 1.5rem",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexDirection: "column", gap: "0.25rem",
          background: "rgba(15,23,42,0.6)",
          borderBottom: "1px solid rgba(148,163,184,0.1)"
        }}>
          <span style={{ fontWeight: 700, fontSize: "1.15rem", color: "#f1f5f9" }}>
            {remoteName}
          </span>
          <span style={{ fontSize: "0.85rem", color: callState === "connected" ? "#34d399" : "#94a3b8" }}>
            {callState === "calling" ? "Подключение..." : formatDuration(callDuration)}
          </span>
        </div>

        {/* Main area */}
        <div style={{
          flex: 1, position: "relative",
          display: "flex", alignItems: "center", justifyContent: "center",
          minHeight: 0, overflow: "hidden"
        }}>
          {isVideo && remoteStream ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }}
            />
          ) : (
            <div style={{
              display: "flex", flexDirection: "column",
              alignItems: "center", gap: "1.25rem",
              animation: "callPulseAvatar 3s ease-in-out infinite"
            }}>
              <div style={{
                width: 120, height: 120, borderRadius: "50%",
                background: "linear-gradient(135deg, rgba(59,130,246,0.3), rgba(139,92,246,0.3))",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "3rem", fontWeight: 700, color: "#e2e8f0",
                border: "3px solid rgba(148,163,184,0.2)"
              }}>
                {initial}
              </div>
              <span style={{ color: "#94a3b8", fontSize: "0.9rem" }}>
                {isVideo ? "Видео..." : "Голосовой звонок"}
              </span>
            </div>
          )}

          {/* Local video PiP */}
          {isVideo && localStream && (
            <div style={{
              position: "absolute", bottom: 110, right: "1.25rem",
              width: 140, height: 105, borderRadius: "14px",
              overflow: "hidden", border: "2px solid rgba(148,163,184,0.25)",
              background: "#1e293b",
              boxShadow: "0 8px 30px rgba(0,0,0,0.4)",
              animation: "callSlideUp 0.4s ease-out"
            }}>
              <video
                ref={localVideoRef} autoPlay playsInline muted
                style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
              />
              {videoOff && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "rgba(0,0,0,0.7)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.75rem", color: "#94a3b8"
                }}>
                  Камера выкл.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div style={{
          padding: "1.25rem 1rem 2rem",
          display: "flex", justifyContent: "center", gap: "1.5rem",
          background: "rgba(15,23,42,0.8)",
          borderTop: "1px solid rgba(148,163,184,0.1)",
          animation: "callSlideUp 0.35s ease-out"
        }}>
          <ControlButton
            icon={<MicIcon off={muted} />}
            label={muted ? "Вкл. микр." : "Микрофон"}
            active={!muted}
            onClick={muted ? unmuteAudio : muteAudio}
          />
          {isVideo && (
            <ControlButton
              icon={<VideoIcon off={videoOff} />}
              label={videoOff ? "Вкл. камеру" : "Камера"}
              active={!videoOff}
              onClick={toggleVideo}
            />
          )}
          <ControlButton
            icon={<PhoneOffIcon />}
            label="Завершить"
            danger
            onClick={endCall}
          />
        </div>
      </div>
    </>
  );
}

function ControlButton({ icon, label, active, danger, onClick }: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  const bg = danger
    ? "linear-gradient(135deg, #ef4444, #dc2626)"
    : active !== false
      ? "rgba(148,163,184,0.15)"
      : "rgba(239,68,68,0.2)";
  const color = danger ? "#fff" : active !== false ? "#e2e8f0" : "#fca5a5";
  const shadow = danger ? "0 4px 20px rgba(239,68,68,0.35)" : "none";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4rem" }}>
      <button
        type="button"
        onClick={onClick}
        style={{
          width: danger ? 58 : 52,
          height: danger ? 58 : 52,
          borderRadius: "50%",
          border: "none",
          background: bg,
          color,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: shadow,
          transition: "transform 0.15s, box-shadow 0.15s"
        }}
      >
        {icon}
      </button>
      <span style={{ fontSize: "0.7rem", color: "#64748b" }}>{label}</span>
    </div>
  );
}
