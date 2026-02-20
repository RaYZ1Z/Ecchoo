import axios from "axios";
import { FormEvent, useState } from "react";

import { useAuth } from "../contexts/AuthContext";

type Mode = "login" | "register";

const MAX_PASSWORD_BYTES = 72;

const AuthPage = () => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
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
        padding: "clamp(1rem, 4vw, 2rem)"
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "rgba(15, 23, 42, 0.85)",
          borderRadius: "24px",
          padding: "clamp(1.25rem, 5vw, 2.5rem)",
          boxShadow: "0 30px 70px rgba(15, 23, 42, 0.45)",
          border: "1px solid rgba(148, 163, 184, 0.2)"
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.5rem",
            marginBottom: "2rem",
            textAlign: "center",
            color: "#f8fafc"
          }}
        >
          <img
            src="/logos/Слой 1.png"
            alt="Echoo"
            style={{ width: "80px", height: "80px", objectFit: "contain" }}
          />
          <h1 style={{ margin: 0, fontSize: "1.75rem" }}>Echoo</h1>
          <p style={{ margin: 0, color: "#94a3b8" }}>
            Войдите, чтобы продолжить общение в вашем защищенном мессенджере
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            background: "rgba(15, 23, 42, 0.6)",
            borderRadius: "14px",
            padding: "0.35rem",
            marginBottom: "1.5rem"
          }}
        >
          <button
            type="button"
            onClick={() => setMode("login")}
            style={{
              border: "none",
              background: mode === "login" ? "#2563eb" : "transparent",
              color: mode === "login" ? "#f8fafc" : "#64748b",
              borderRadius: "12px",
              padding: "0.6rem 0",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            Войти
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            style={{
              border: "none",
              background: mode === "register" ? "#2563eb" : "transparent",
              color: mode === "register" ? "#f8fafc" : "#64748b",
              borderRadius: "12px",
              padding: "0.6rem 0",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            Регистрация
          </button>
        </div>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {mode === "register" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <label htmlFor="username" style={{ color: "#cbd5f5", fontSize: "0.85rem" }}>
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
                style={{
                  padding: "0.75rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(148, 163, 184, 0.25)",
                  background: "rgba(15, 23, 42, 0.6)",
                  color: "#f8fafc"
                }}
              />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <label htmlFor="email" style={{ color: "#cbd5f5", fontSize: "0.85rem" }}>
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              style={{
                padding: "0.75rem",
                borderRadius: "12px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.6)",
                color: "#f8fafc"
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
            <label htmlFor="password" style={{ color: "#cbd5f5", fontSize: "0.85rem" }}>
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
              style={{
                padding: "0.75rem",
                borderRadius: "12px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.6)",
                color: "#f8fafc"
              }}
            />
          </div>
          {error && (
            <div
              style={{
                background: "rgba(248, 113, 113, 0.15)",
                border: "1px solid rgba(248, 113, 113, 0.4)",
                color: "#fecaca",
                borderRadius: "12px",
                padding: "0.75rem"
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
              borderRadius: "12px",
              border: "none",
              background: loading ? "#1d4ed8" : "#2563eb",
              color: "#f8fafc",
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "0 14px 30px rgba(37, 99, 235, 0.25)"
            }}
          >
            {loading ? "Подождите..." : mode === "login" ? "Войти" : "Создать аккаунт"}
          </button>
        </form>
        <div
          style={{
            marginTop: "1.5rem",
            color: "#94a3b8",
            fontSize: "0.9rem",
            textAlign: "center"
          }}
        >
          {mode === "login" ? "Нет аккаунта?" : "Уже есть аккаунт?"}{" "}
          <button
            type="button"
            onClick={toggleMode}
            style={{
              background: "none",
              border: "none",
              color: "#60a5fa",
              cursor: "pointer",
              fontWeight: 600
            }}
          >
            {mode === "login" ? "Создать" : "Войти"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
