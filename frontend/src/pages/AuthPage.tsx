import axios from "axios";
import { FormEvent, useEffect, useState } from "react";

import { useAuth } from "../contexts/AuthContext";
import { confirmEmail, resendConfirmationCode } from "../services/api";

type Mode = "login" | "register" | "confirm";

const MAX_PASSWORD_BYTES = 72;

const EchoWaveBackground = () => (
  <div style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
    <svg
      viewBox="0 0 1440 400"
      preserveAspectRatio="none"
      style={{ position: "absolute", bottom: 0, left: 0, width: "100%", height: "45%", opacity: 0.07 }}
    >
      <path
        d="M0,200 C240,100 480,300 720,200 C960,100 1200,300 1440,200 L1440,400 L0,400Z"
        fill="url(#wave1)"
      >
        <animate attributeName="d" dur="8s" repeatCount="indefinite" values="
          M0,200 C240,100 480,300 720,200 C960,100 1200,300 1440,200 L1440,400 L0,400Z;
          M0,200 C240,280 480,120 720,200 C960,280 1200,120 1440,200 L1440,400 L0,400Z;
          M0,200 C240,100 480,300 720,200 C960,100 1200,300 1440,200 L1440,400 L0,400Z"
        />
      </path>
      <path
        d="M0,240 C200,160 400,320 600,240 C800,160 1000,320 1200,240 C1300,200 1380,260 1440,240 L1440,400 L0,400Z"
        fill="url(#wave2)"
        opacity="0.6"
      >
        <animate attributeName="d" dur="6s" repeatCount="indefinite" values="
          M0,240 C200,160 400,320 600,240 C800,160 1000,320 1200,240 C1300,200 1380,260 1440,240 L1440,400 L0,400Z;
          M0,240 C200,300 400,180 600,240 C800,300 1000,180 1200,240 C1300,260 1380,220 1440,240 L1440,400 L0,400Z;
          M0,240 C200,160 400,320 600,240 C800,160 1000,320 1200,240 C1300,200 1380,260 1440,240 L1440,400 L0,400Z"
        />
      </path>
      <defs>
        <linearGradient id="wave1" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id="wave2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
    </svg>
    {/* Subtle concentric rings */}
    <div style={{
      position: "absolute", top: "15%", left: "50%", transform: "translateX(-50%)",
      width: 600, height: 600, borderRadius: "50%",
      border: "1px solid rgba(34,211,238,0.04)",
      animation: "echo-ripple 8s ease-out infinite"
    }} />
    <div style={{
      position: "absolute", top: "15%", left: "50%", transform: "translateX(-50%)",
      width: 600, height: 600, borderRadius: "50%",
      border: "1px solid rgba(99,102,241,0.04)",
      animation: "echo-ripple 8s ease-out infinite 2s"
    }} />
  </div>
);

const inputStyle = {
  padding: "0.8rem 1rem",
  borderRadius: "var(--echo-radius)",
  border: "1px solid var(--echo-glass-border)",
  background: "var(--echo-glass)",
  backdropFilter: "blur(12px)",
  color: "var(--echo-text)",
  fontSize: "0.95rem",
  outline: "none",
  transition: "border-color var(--echo-transition), box-shadow var(--echo-transition)",
  width: "100%",
  boxSizing: "border-box" as const
};

const RESEND_COOLDOWN_SEC = 60;

const ResendCodeBlock = ({
  email,
  resendCooldownUntil,
  setResendCooldownUntil,
  resendLoading,
  setResendLoading,
  setError
}: {
  email: string;
  resendCooldownUntil: number;
  setResendCooldownUntil: (n: number) => void;
  resendLoading: boolean;
  setResendLoading: (b: boolean) => void;
  setError: (s: string | null) => void;
}) => {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const update = () => {
      const left = Math.max(0, Math.ceil((resendCooldownUntil - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [resendCooldownUntil]);

  const handleResend = async () => {
    if (secondsLeft > 0 || resendLoading) return;
    setError(null);
    setResendLoading(true);
    try {
      await resendConfirmationCode(email);
      setResendCooldownUntil(Date.now() + RESEND_COOLDOWN_SEC * 1000);
    } catch (err) {
      let message = "Не удалось отправить код повторно";
      if (axios.isAxiosError(err)) {
        const detail = err.response?.data?.detail;
        if (detail && typeof detail === "string") message = detail;
      }
      setError(message);
    } finally {
      setResendLoading(false);
    }
  };

  const canResend = secondsLeft <= 0 && !resendLoading;

  return (
    <div style={{ marginTop: "0.75rem" }}>
      {canResend ? (
        <button
          type="button"
          onClick={handleResend}
          style={{
            background: "none",
            border: "none",
            color: "var(--echo-accent)",
            cursor: "pointer",
            fontSize: "0.8rem",
            fontWeight: 600,
            padding: 0
          }}
        >
          {resendLoading ? "Отправка…" : "Отправить код повторно"}
        </button>
      ) : (
        <span style={{ fontSize: "0.8rem", color: "var(--echo-text-muted)" }}>
          Повторно через {secondsLeft} сек
        </span>
      )}
    </div>
  );
};

const AuthPage = () => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmCode, setConfirmCode] = useState("");
  const [justRegisteredEmail, setJustRegisteredEmail] = useState<string | null>(null);
  const [resendCooldownUntil, setResendCooldownUntil] = useState(0);
  const [resendLoading, setResendLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (mode === "confirm") {
      if (!justRegisteredEmail) {
        setError("Сначала зарегистрируйтесь, чтобы получить код.");
        return;
      }
      if (!confirmCode.trim()) {
        setError("Введите код подтверждения из письма.");
        return;
      }
      setLoading(true);
      try {
        await confirmEmail(justRegisteredEmail, confirmCode.trim());
        setError(null);
        await login(justRegisteredEmail, password);
      } catch (err) {
        let message = "Не удалось подтвердить email";
        if (axios.isAxiosError(err)) {
          const detail = err.response?.data?.detail;
          if (detail && typeof detail === "string") {
            message = detail;
          }
        }
        setError(message);
      } finally {
        setLoading(false);
      }
      return;
    }
    const passwordBytes = new TextEncoder().encode(password).length;
    if (passwordBytes > MAX_PASSWORD_BYTES) {
      setError("Пароль не должен превышать 72 байта (обычно до 72 латинских символов).");
      return;
    }
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(username, email, password);
        setJustRegisteredEmail(email);
        setConfirmCode("");
        setResendCooldownUntil(Date.now() + 60_000);
        setMode("confirm");
      }
    } catch (err) {
      let message = mode === "login" ? "Неверный email или пароль" : "Не удалось создать учетную запись";
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const detail = err.response?.data?.detail;
        if ((mode === "register" || status === 422) && detail) {
          if (typeof detail === "string") {
            message = detail;
          } else if (Array.isArray(detail) && detail.length > 0) {
            const first = detail[0];
            if (first && typeof first.msg === "string") {
              message = first.msg;
            }
          }
        }
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setMode((prev) => (prev === "login" ? "register" : "login"));
    setError(null);
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(1rem, 4vw, 2rem)",
        position: "relative"
      }}
    >
      <EchoWaveBackground />

      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          borderRadius: "var(--echo-radius-xl)",
          padding: "clamp(1.5rem, 5vw, 2.5rem)",
          boxShadow: "var(--echo-shadow-lg), var(--echo-glow)",
          border: "1px solid var(--echo-glass-border)",
          position: "relative",
          zIndex: 1,
          animation: "echo-scale-in 0.4s ease-out"
        }}
      >
        {/* Logo + Title */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.6rem",
            marginBottom: "2rem",
            textAlign: "center"
          }}
        >
          <div style={{ position: "relative" }}>
            <img
              src="/logos/Слой 1.png"
              alt="Echoo"
              style={{
                width: 80,
                height: 80,
                objectFit: "contain",
                filter: "drop-shadow(0 0 20px rgba(34,211,238,0.2))"
              }}
            />
            <div style={{
              position: "absolute", inset: -8, borderRadius: "50%",
              border: "1px solid rgba(34,211,238,0.1)",
              animation: "echo-pulse 3s ease-in-out infinite"
            }} />
          </div>
          <h1 style={{
            margin: 0, fontSize: "1.8rem", fontWeight: 700,
            background: "var(--echo-accent-gradient)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text"
          }}>
            Echoo
          </h1>
          <p style={{ margin: 0, color: "var(--echo-text-secondary)", fontSize: "0.9rem" }}>
            Войдите, чтобы продолжить общение
          </p>
        </div>

        {/* Mode toggle */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            background: "var(--echo-glass)",
            borderRadius: "var(--echo-radius)",
            padding: "4px",
            marginBottom: "1.5rem",
            border: "1px solid var(--echo-border)"
          }}
        >
          {(["login", "register"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                border: "none",
                background: mode === m
                  ? "var(--echo-accent-button)"
                  : "transparent",
                color: mode === m ? "#fff" : "var(--echo-text-muted)",
                borderRadius: "var(--echo-radius-sm)",
                padding: "0.6rem 0",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all var(--echo-transition)",
                fontSize: "0.9rem"
              }}
            >
                {m === "login" ? "Войти" : "Регистрация"}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {mode === "register" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <label htmlFor="username" style={{ color: "var(--echo-text-secondary)", fontSize: "0.82rem", fontWeight: 500 }}>
                Имя пользователя
              </label>
              <input
                id="username"
                type="text"
                required
                minLength={3}
                maxLength={50}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="echoo_user"
                style={inputStyle}
              />
            </div>
          )}
          {mode !== "confirm" && (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <label htmlFor="email" style={{ color: "var(--echo-text-secondary)", fontSize: "0.82rem", fontWeight: 500 }}>
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  style={inputStyle}
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <label htmlFor="password" style={{ color: "var(--echo-text-secondary)", fontSize: "0.82rem", fontWeight: 500 }}>
                  Пароль
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  style={inputStyle}
                />
              </div>
            </>
          )}
          {mode === "confirm" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <label htmlFor="confirm_code" style={{ color: "var(--echo-text-secondary)", fontSize: "0.82rem", fontWeight: 500 }}>
                Код подтверждения
              </label>
              <input
                id="confirm_code"
                type="text"
                required
                value={confirmCode}
                onChange={(event) => setConfirmCode(event.target.value)}
                placeholder="Введите код из письма"
                style={inputStyle}
              />
              <p style={{ margin: 0, marginTop: "0.25rem", fontSize: "0.78rem", color: "var(--echo-text-muted)" }}>
                Мы отправили шестизначный код на почту {justRegisteredEmail ?? "ваш email"}.
              </p>
              {justRegisteredEmail && (
                <ResendCodeBlock
                  email={justRegisteredEmail}
                  resendCooldownUntil={resendCooldownUntil}
                  setResendCooldownUntil={setResendCooldownUntil}
                  resendLoading={resendLoading}
                  setResendLoading={setResendLoading}
                  setError={setError}
                />
              )}
            </div>
          )}
          {error && (
            <div
              style={{
                background: "var(--echo-error-dim)",
                border: "1px solid rgba(248, 113, 113, 0.2)",
                color: "#fecaca",
                borderRadius: "var(--echo-radius-sm)",
                padding: "0.75rem 1rem",
                fontSize: "0.88rem",
                backdropFilter: "blur(8px)"
              }}
            >
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "0.85rem",
              borderRadius: "var(--echo-radius)",
              border: "none",
              background: loading ? "rgba(34,211,238,0.2)" : "var(--echo-accent-button)",
              color: "#fff",
              fontWeight: 600,
              cursor: loading ? "wait" : "pointer",
              boxShadow: loading ? "none" : "var(--echo-glow-accent)",
              fontSize: "0.95rem",
              transition: "all var(--echo-transition)"
            }}
          >
            {loading
              ? "Подождите..."
              : mode === "login"
              ? "Войти"
              : mode === "register"
              ? "Создать аккаунт"
              : "Подтвердить email"}
          </button>
        </form>
        <div
          style={{
            marginTop: "1.5rem",
            color: "var(--echo-text-secondary)",
            fontSize: "0.88rem",
            textAlign: "center"
          }}
        >
          {mode === "confirm" ? (
            <>
              Уже подтвердили?{" "}
              <button
                type="button"
                onClick={() => setMode("login")}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--echo-accent)",
                  cursor: "pointer",
                  fontWeight: 600
                }}
              >
                Войти
              </button>
            </>
          ) : (
            <>
              {mode === "login" ? "Нет аккаунта?" : "Уже есть аккаунт?"}{" "}
              <button
                type="button"
                onClick={toggleMode}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--echo-accent)",
                  cursor: "pointer",
                  fontWeight: 600
                }}
              >
                {mode === "login" ? "Создать" : "Войти"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
