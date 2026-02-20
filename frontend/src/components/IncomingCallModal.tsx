import { useCall } from "../contexts/CallContext";
import Avatar from "./Avatar";

const pulseKeyframes = `
@keyframes callPulse {
  0% { box-shadow: 0 0 0 0 rgba(34,197,94,0.5); }
  70% { box-shadow: 0 0 0 20px rgba(34,197,94,0); }
  100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); }
}
@keyframes callRing {
  0%, 100% { transform: rotate(0deg); }
  10% { transform: rotate(14deg); }
  20% { transform: rotate(-10deg); }
  30% { transform: rotate(8deg); }
  40% { transform: rotate(-6deg); }
  50% { transform: rotate(0deg); }
}
@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}
`;

export default function IncomingCallModal() {
  const { callState, callInfo, acceptCall, rejectCall } = useCall();

  if (callState !== "ringing" || !callInfo || callInfo.isInitiator) return null;

  return (
    <>
      <style>{pulseKeyframes}</style>
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(0,0,0,0.8)",
          backdropFilter: "blur(12px)"
        }}
      >
        <div
          style={{
            background: "linear-gradient(145deg, rgba(15,23,42,0.97), rgba(30,41,59,0.97))",
            border: "1px solid rgba(148,163,184,0.15)",
            borderRadius: "28px",
            padding: "2.5rem 2rem",
            maxWidth: 340,
            width: "90%",
            textAlign: "center",
            boxShadow: "0 30px 100px rgba(0,0,0,0.6)",
            animation: "fadeIn 0.25s ease-out"
          }}
        >
          <div style={{ marginBottom: "1.5rem", display: "flex", justifyContent: "center" }}>
            <div style={{ animation: "callPulse 1.5s infinite", borderRadius: "50%" }}>
              <Avatar src={null} name={callInfo.remoteUsername} size={90} />
            </div>
          </div>

          <p style={{ margin: "0 0 0.15rem", fontSize: "1.35rem", fontWeight: 700, color: "#f1f5f9" }}>
            {callInfo.remoteUsername}
          </p>
          <p style={{ margin: "0 0 2rem", color: "#94a3b8", fontSize: "0.9rem", letterSpacing: "0.02em" }}>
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
                  boxShadow: "0 4px 20px rgba(239,68,68,0.4)",
                  transition: "transform 0.15s, box-shadow 0.15s"
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
                  <line x1="23" y1="1" x2="1" y2="23" />
                </svg>
              </button>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Отклонить</span>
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
                  boxShadow: "0 4px 20px rgba(34,197,94,0.4)",
                  animation: "callRing 2s ease-in-out infinite",
                  transition: "transform 0.15s, box-shadow 0.15s"
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
              </button>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Принять</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
