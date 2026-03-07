import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const useEscapeKey = (onEscape: () => void) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onEscape();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onEscape]);
};

import Avatar from "./Avatar";
import { UserProfile, UserPublic } from "../types/api";

interface ProfileEditModalProps {
  user: UserProfile;
  onClose: () => void;
  onUpdate: (payload: { username?: string; bio?: string | null }) => Promise<UserPublic>;
  onUploadAvatar: (file: File) => Promise<UserPublic>;
}

const fieldStyle = {
  width: "100%",
  padding: "0.75rem 1rem",
  borderRadius: "var(--echo-radius)",
  border: "1px solid var(--echo-glass-border)",
  background: "var(--echo-glass)",
  backdropFilter: "blur(8px)",
  color: "var(--echo-text)",
  fontSize: "1rem",
  boxSizing: "border-box" as const,
  outline: "none",
  transition: "border-color var(--echo-transition)"
};

const ProfileEditModal = ({ user, onClose, onUpdate, onUploadAvatar }: ProfileEditModalProps) => {
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUsername(user.username);
    setBio(user.bio ?? "");
  }, [user.username, user.bio]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextUsername = username.trim();
    const nextBio = bio.trim();
    if (nextUsername.length < 3) {
      setError("Имя — минимум 3 символа");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onUpdate({
        username: nextUsername,
        bio: nextBio.length === 0 ? null : nextBio
      });
      onClose();
    } catch {
      setError("Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  useEscapeKey(onClose);

  const isSaveDisabled = saving || username.trim().length < 3;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-edit-title"
      onClick={handleBackdropClick}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(4, 8, 16, 0.85)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        padding: "1rem",
        animation: "echo-call-fade-in 0.2s ease-out",
        boxSizing: "border-box"
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          width: "100%",
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(24px)",
          borderRadius: "var(--echo-radius-xl)",
          border: "1px solid var(--echo-glass-border)",
          boxShadow: "var(--echo-shadow-lg), var(--echo-glow)",
          overflow: "hidden",
          animation: "echo-scale-in 0.25s ease-out"
        }}
      >
        <div
          style={{
            padding: "1.25rem 1.5rem",
            borderBottom: "1px solid var(--echo-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0
          }}
        >
          <h2 id="profile-edit-title" style={{ margin: 0, fontSize: "1.2rem", fontWeight: 600, color: "var(--echo-text)" }}>
            Редактировать профиль
          </h2>
          <button
            type="button"
            onClick={onClose}
            title="Закрыть"
            style={{
              width: 36,
              height: 36,
              borderRadius: "var(--echo-radius-sm)",
              border: "1px solid var(--echo-border)",
              background: "var(--echo-glass)",
              color: "var(--echo-text-secondary)",
              fontSize: "1.2rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            padding: "1.25rem 1.5rem 1.5rem",
            display: "flex",
            flexDirection: "column",
            gap: "1rem"
          }}
        >
          {error && (
            <div
              style={{
                padding: "0.65rem 1rem",
                borderRadius: "var(--echo-radius-sm)",
                background: "var(--echo-error-dim)",
                border: "1px solid rgba(248,113,113,0.15)",
                color: "#fca5a5",
                fontSize: "0.85rem"
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            <label htmlFor="modal-username" style={{ fontSize: "0.8rem", color: "var(--echo-text-secondary)", fontWeight: 500 }}>
              Имя пользователя
            </label>
            <input
              id="modal-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              maxLength={50}
              autoFocus
              style={fieldStyle}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            <label htmlFor="modal-bio" style={{ fontSize: "0.8rem", color: "var(--echo-text-secondary)", fontWeight: 500 }}>
              О себе
            </label>
            <textarea
              id="modal-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={3}
              placeholder="Краткое описание о себе..."
              style={{ ...fieldStyle, resize: "vertical", minHeight: 88 }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "0.25rem" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "0.75rem 1.25rem",
                borderRadius: "var(--echo-radius)",
                border: "1px solid var(--echo-border)",
                background: "transparent",
                color: "var(--echo-text-secondary)",
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={isSaveDisabled}
              style={{
                padding: "0.75rem 1.5rem",
                borderRadius: "var(--echo-radius)",
                border: "none",
                background: isSaveDisabled ? "rgba(34,211,238,0.15)" : "var(--echo-accent-button)",
                color: isSaveDisabled ? "var(--echo-text-muted)" : "#fff",
                fontWeight: 600,
                cursor: isSaveDisabled ? "not-allowed" : "pointer",
                boxShadow: isSaveDisabled ? "none" : "var(--echo-glow-accent)"
              }}
            >
              {saving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};

export default ProfileEditModal;
