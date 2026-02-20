import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";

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

const ProfileEditModal = ({
  user,
  onClose,
  onUpdate,
  onUploadAvatar
}: ProfileEditModalProps) => {
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    setError(null);
    try {
      await onUploadAvatar(file);
    } catch {
      setError("Не удалось обновить аватар");
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  useEscapeKey(onClose);

  const isSaveDisabled = saving || username.trim().length < 3;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-edit-title"
      onClick={handleBackdropClick}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(2, 6, 23, 0.75)",
        backdropFilter: "blur(6px)",
        padding: "1rem"
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "rgba(15, 23, 42, 0.98)",
          borderRadius: "24px",
          border: "1px solid rgba(148, 163, 184, 0.2)",
          boxShadow: "0 25px 80px rgba(0, 0, 0, 0.5)",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            padding: "1.25rem 1.5rem",
            borderBottom: "1px solid rgba(148, 163, 184, 0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}
        >
          <h2 id="profile-edit-title" style={{ margin: 0, fontSize: "1.25rem", fontWeight: 600, color: "#f8fafc" }}>
            Редактировать профиль
          </h2>
          <button
            type="button"
            onClick={onClose}
            title="Закрыть"
            style={{
              width: 36,
              height: 36,
              borderRadius: "12px",
              border: "none",
              background: "rgba(148, 163, 184, 0.15)",
              color: "#94a3b8",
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

        <form onSubmit={handleSubmit} style={{ padding: "1.5rem" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "1.5rem" }}>
            <div style={{ position: "relative" }}>
              <Avatar src={user.avatar_url} name={user.username} size={96} online={user.online} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                title="Сменить аватар"
                style={{
                  position: "absolute",
                  bottom: 0,
                  right: 0,
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  border: "2px solid rgba(15, 23, 42, 0.98)",
                  background: "rgba(59, 130, 246, 0.9)",
                  color: "#fff",
                  cursor: avatarUploading ? "wait" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem"
                }}
              >
                {avatarUploading ? "…" : "✎"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleAvatarChange}
              />
            </div>
            <div style={{ marginTop: "0.75rem", fontSize: "0.85rem", color: "#94a3b8" }}>
              Нажмите на иконку, чтобы изменить фото
            </div>
          </div>

          {error && (
            <div
              style={{
                padding: "0.75rem 1rem",
                borderRadius: "12px",
                background: "rgba(239, 68, 68, 0.15)",
                color: "#fca5a5",
                fontSize: "0.9rem",
                marginBottom: "1rem"
              }}
            >
              {error}
            </div>
          )}

          <div style={{ marginBottom: "1rem" }}>
            <label
              htmlFor="modal-username"
              style={{ display: "block", fontSize: "0.85rem", color: "#94a3b8", marginBottom: "0.4rem" }}
            >
              Имя пользователя
            </label>
            <input
              id="modal-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              maxLength={50}
              autoFocus
              style={{
                width: "100%",
                padding: "0.75rem 1rem",
                borderRadius: "14px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.6)",
                color: "#f8fafc",
                fontSize: "1rem",
                boxSizing: "border-box"
              }}
            />
          </div>

          <div style={{ marginBottom: "1.5rem" }}>
            <label
              htmlFor="modal-bio"
              style={{ display: "block", fontSize: "0.85rem", color: "#94a3b8", marginBottom: "0.4rem" }}
            >
              О себе
            </label>
            <textarea
              id="modal-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={4}
              placeholder="Краткое описание о себе..."
              style={{
                width: "100%",
                padding: "0.75rem 1rem",
                borderRadius: "14px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.6)",
                color: "#f8fafc",
                fontSize: "1rem",
                resize: "vertical",
                minHeight: 100,
                boxSizing: "border-box"
              }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "0.75rem 1.25rem",
                borderRadius: "14px",
                border: "1px solid rgba(148, 163, 184, 0.3)",
                background: "transparent",
                color: "#94a3b8",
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
                borderRadius: "14px",
                border: "none",
                background: isSaveDisabled ? "rgba(37, 99, 235, 0.4)" : "linear-gradient(135deg, #38bdf8, #2563eb)",
                color: "#f8fafc",
                fontWeight: 600,
                cursor: isSaveDisabled ? "not-allowed" : "pointer"
              }}
            >
              {saving ? "Сохранение…" : "Сохранить"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileEditModal;
