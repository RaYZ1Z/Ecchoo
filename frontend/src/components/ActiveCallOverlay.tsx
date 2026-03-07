import { useRef, useEffect, useCallback } from "react";
import { useCall } from "../contexts/CallContext";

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

function SoundWavesBg() {
  return (
    <svg
      viewBox="0 0 1440 200"
      preserveAspectRatio="none"
      style={{
        position: "absolute", bottom: 0, left: 0, width: "100%", height: "30%",
        opacity: 0.04, pointerEvents: "none"
      }}
    >
      <path d="M0,100 C360,40 720,160 1080,100 C1260,70 1380,130 1440,100 L1440,200 L0,200Z" fill="var(--echo-accent)">
        <animate attributeName="d" dur="6s" repeatCount="indefinite" values="
          M0,100 C360,40 720,160 1080,100 C1260,70 1380,130 1440,100 L1440,200 L0,200Z;
          M0,100 C360,150 720,50 1080,100 C1260,130 1380,80 1440,100 L1440,200 L0,200Z;
          M0,100 C360,40 720,160 1080,100 C1260,70 1380,130 1440,100 L1440,200 L0,200Z"
        />
      </path>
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
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.volume = 1;
      remoteAudioRef.current.play().catch(() => {});
    }
    if (isVideo && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.muted = true;
      remoteVideoRef.current.volume = 1;
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [remoteStream, isVideo]);

  if (callState !== "connected" && callState !== "calling") return null;
  const remoteName = callInfo?.remoteUsername ?? "Звонок";
  const initial = remoteName.charAt(0).toUpperCase();

  return (
    <>
      <audio ref={attachRemoteAudio} autoPlay style={{ position: "absolute", width: 0, height: 0, opacity: 0, pointerEvents: "none" }} />
      <div style={{
        position: "fixed", inset: 0, zIndex: 9998,
        background: "linear-gradient(180deg, var(--echo-bg-deep) 0%, var(--echo-bg) 50%, var(--echo-bg-raised) 100%)",
        display: "flex", flexDirection: "column",
        animation: "echo-call-fade-in 0.3s ease-out",
        overflow: "hidden"
      }}>
        <SoundWavesBg />

        {/* Header */}
        <div style={{
          padding: "1rem 1.5rem",
          display: "flex", alignItems: "center", justifyContent: "center",
          flexDirection: "column", gap: "0.25rem",
          background: "var(--echo-glass)",
          backdropFilter: "blur(16px)",
          borderBottom: "1px solid var(--echo-border)",
          position: "relative", zIndex: 1
        }}>
          <span style={{ fontWeight: 700, fontSize: "1.15rem", color: "var(--echo-text)" }}>
            {remoteName}
          </span>
          <span style={{
            fontSize: "0.85rem",
            color: callState === "connected" ? "var(--echo-online)" : "var(--echo-text-secondary)"
          }}>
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
              alignItems: "center", gap: "1.5rem",
              animation: "echo-avatar-pulse 3s ease-in-out infinite"
            }}>
              <div style={{ position: "relative" }}>
                {/* Echo rings around avatar */}
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    style={{
                      position: "absolute",
                      inset: -16 - i * 14,
                      borderRadius: "50%",
                      border: `1px solid rgba(var(--echo-accent-rgb), ${0.12 - i * 0.03})`,
                      animation: `echo-ring-expand 4s ease-out infinite ${i * 1.2}s`
                    }}
                  />
                ))}
                <div style={{
                  width: 120, height: 120, borderRadius: "50%",
                  background: "linear-gradient(135deg, rgba(var(--echo-accent-rgb), 0.15), rgba(99,102,241,0.15))",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "3rem", fontWeight: 700, color: "var(--echo-text)",
                  border: "2px solid var(--echo-border-accent)",
                  boxShadow: "var(--echo-glow-strong)"
                }}>
                  {initial}
                </div>
              </div>
              {/* Sound wave bars */}
              <div style={{ display: "flex", gap: 3, alignItems: "center", height: 24 }}>
                {[0.2, 0.5, 0.8, 1, 0.7, 0.4, 0.6, 0.9, 0.5, 0.3].map((delay, i) => (
                  <div
                    key={i}
                    style={{
                      width: 3,
                      height: "100%",
                      borderRadius: 2,
                      background: `rgba(var(--echo-accent-rgb), ${0.3 + delay * 0.3})`,
                      animation: `echo-sound-bar ${0.6 + delay * 0.4}s ease-in-out infinite ${delay * 0.15}s`,
                      transformOrigin: "center"
                    }}
                  />
                ))}
              </div>
              <span style={{ color: "var(--echo-text-secondary)", fontSize: "0.88rem" }}>
                {isVideo ? "Видео..." : "Голосовой звонок"}
              </span>
            </div>
          )}

          {/* Local video PiP */}
          {isVideo && localStream && (
            <div style={{
              position: "absolute", bottom: 110, right: "1.25rem",
              width: 140, height: 105, borderRadius: "var(--echo-radius)",
              overflow: "hidden",
              border: "1px solid var(--echo-border-accent)",
              background: "var(--echo-bg)",
              boxShadow: "var(--echo-shadow), var(--echo-glow)",
              animation: "echo-call-slide-up 0.4s ease-out"
            }}>
              <video
                ref={localVideoRef} autoPlay playsInline muted
                style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
              />
              {videoOff && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "rgba(0,0,0,0.7)",
                  backdropFilter: "blur(8px)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.75rem", color: "var(--echo-text-secondary)"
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
          background: "var(--echo-glass)",
          backdropFilter: "blur(16px)",
          borderTop: "1px solid var(--echo-border)",
          animation: "echo-call-slide-up 0.35s ease-out",
          position: "relative", zIndex: 1
        }}>
          <ControlButton
            icon={<MicIcon off={muted} />}
            label={muted ? "Вкл. микр." : "Микрофон"}
            active={!muted}
            onClick={(e) => { e.stopPropagation(); e.preventDefault(); (muted ? unmuteAudio : muteAudio)(); }}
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
  onClick: (e: React.MouseEvent) => void;
}) {
  const bg = danger
    ? "linear-gradient(135deg, #ef4444, #dc2626)"
    : active !== false
      ? "var(--echo-glass)"
      : "var(--echo-error-dim)";
  const color = danger ? "#fff" : active !== false ? "var(--echo-text)" : "#fca5a5";
  const shadow = danger ? "0 4px 24px rgba(239,68,68,0.3)" : active !== false ? "var(--echo-glow)" : "none";
  const borderColor = danger ? "transparent" : active !== false ? "var(--echo-glass-border)" : "rgba(248,113,113,0.15)";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4rem" }}>
      <button
        type="button"
        onClick={onClick}
        style={{
          width: danger ? 58 : 52,
          height: danger ? 58 : 52,
          borderRadius: "50%",
          border: `1px solid ${borderColor}`,
          background: bg,
          backdropFilter: danger ? "none" : "blur(12px)",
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
      <span style={{ fontSize: "0.7rem", color: "var(--echo-text-muted)" }}>{label}</span>
    </div>
  );
}
