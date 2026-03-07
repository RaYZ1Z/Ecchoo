import { useCall } from "../contexts/CallContext";
import Avatar from "./Avatar";

export default function IncomingCallModal() {
  const { callState, callInfo, acceptCall, rejectCall } = useCall();

  if (callState !== "ringing" || !callInfo || callInfo.isInitiator) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(4, 8, 16, 0.85)",
        backdropFilter: "blur(16px)",
        animation: "echo-call-fade-in 0.25s ease-out"
      }}
    >
      <div
        style={{
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(24px)",
          border: "1px solid var(--echo-glass-border)",
          borderRadius: "var(--echo-radius-xl)",
          padding: "2.5rem 2rem",
          maxWidth: 340,
          width: "90%",
          textAlign: "center",
          boxShadow: "var(--echo-shadow-lg), var(--echo-glow-strong)",
          animation: "echo-scale-in 0.3s ease-out",
          position: "relative",
          overflow: "hidden"
        }}
      >
        {/* Echo rings behind avatar */}
        <div style={{ position: "relative", marginBottom: "1.5rem", display: "flex", justifyContent: "center" }}>
          <div style={{ position: "relative" }}>
            {/* Expanding echo rings */}
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  inset: -20 - i * 16,
                  borderRadius: "50%",
                  border: `1.5px solid rgba(var(--echo-accent-rgb), ${0.2 - i * 0.06})`,
                  animation: `echo-ring-expand 3s ease-out infinite ${i * 0.8}s`
                }}
              />
            ))}
            <div style={{ animation: "echo-call-pulse 1.5s infinite", borderRadius: "50%" }}>
              <Avatar src={null} name={callInfo.remoteUsername} size={90} />
            </div>
          </div>
        </div>

        <p style={{ margin: "0 0 0.15rem", fontSize: "1.3rem", fontWeight: 700, color: "var(--echo-text)" }}>
          {callInfo.remoteUsername}
        </p>
        <p style={{
          margin: "0 0 2rem",
          color: "var(--echo-text-secondary)",
          fontSize: "0.88rem",
          letterSpacing: "0.02em"
        }}>
          {callInfo.withVideo ? "Видеозвонок..." : "Голосовой звонок..."}
        </p>

        <div style={{ display: "flex", gap: "2rem", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={rejectCall}
              style={{
                width: 60,
                height: 60,
                borderRadius: "50%",
                border: "none",
                background: "linear-gradient(135deg, #ef4444, #dc2626)",
                color: "#fff",
                cursor: "pointer",
                fontSize: "1.5rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 24px rgba(239,68,68,0.35)",
                transition: "transform 0.15s, box-shadow 0.15s"
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
                <line x1="23" y1="1" x2="1" y2="23" />
              </svg>
            </button>
            <span style={{ fontSize: "0.72rem", color: "var(--echo-text-secondary)" }}>Отклонить</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={acceptCall}
              style={{
                width: 60,
                height: 60,
                borderRadius: "50%",
                border: "none",
                background: "linear-gradient(135deg, #22c55e, #16a34a)",
                color: "#fff",
                cursor: "pointer",
                fontSize: "1.5rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 24px rgba(34,197,94,0.35)",
                animation: "echo-call-ring 2s ease-in-out infinite",
                transition: "transform 0.15s, box-shadow 0.15s"
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
            </button>
            <span style={{ fontSize: "0.72rem", color: "var(--echo-text-secondary)" }}>Принять</span>
          </div>
        </div>
      </div>
    </div>
  );
}
