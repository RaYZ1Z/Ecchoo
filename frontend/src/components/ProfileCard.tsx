import { ChangeEvent, useMemo, useRef, useState } from "react";

import Avatar from "./Avatar";
import ProfileEditModal from "./ProfileEditModal";
import { UserProfile, UserPublic } from "../types/api";
import { formatDateTime } from "../utils/datetime";

interface ProfileCardProps {
  user: UserProfile;
  onUpdate: (payload: { username?: string; bio?: string | null }) => Promise<UserPublic>;
  onUploadAvatar: (file: File) => Promise<UserPublic>;
  onLogout: () => Promise<void>;
  stats: {
    totalChats: number;
    pinnedChats: number;
    unreadCount: number;
  };
}

const ProfileCard = ({ user, onUpdate, onUploadAvatar, onLogout, stats }: ProfileCardProps) => {
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const statusLabel = useMemo(() => {
    if (user.online) return "в сети";
    if (user.last_seen) return formatDateTime(user.last_seen);
    return "—";
  }, [user.online, user.last_seen]);

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAvatarUploading(true);
    setFeedback(null);
    setError(null);
    try {
      await onUploadAvatar(file);
      setFeedback("Аватар обновлён");
    } catch {
      setError("Не удалось обновить аватар");
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleLogout = async () => {
    setFeedback(null);
    setError(null);
    await onLogout();
  };

  return (
    <div
      style={{
        background: "var(--echo-glass-strong)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderRadius: "var(--echo-radius-lg)",
        border: "1px solid var(--echo-glass-border)",
        overflow: "hidden",
        boxShadow: "var(--echo-shadow), var(--echo-glow)"
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "1rem 1.25rem",
          display: "flex",
          alignItems: "center",
          gap: "1rem",
          cursor: "pointer",
          borderBottom: expanded ? "1px solid var(--echo-border)" : "none",
          transition: "background var(--echo-transition)"
        }}
        onClick={() => setExpanded((e) => !e)}
        onKeyDown={(e) => e.key === "Enter" && setExpanded((x) => !x)}
        role="button"
        tabIndex={0}
      >
        <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
          <Avatar src={user.avatar_url} name={user.username} size={52} online={user.online} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={avatarUploading}
            title="Сменить аватар"
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              border: "none",
              background: avatarUploading ? "rgba(0,0,0,0.5)" : "transparent",
              cursor: avatarUploading ? "wait" : "pointer",
              opacity: avatarUploading ? 1 : 0,
              transition: "opacity 0.2s"
            }}
          >
            {avatarUploading && <span style={{ color: "#fff", fontSize: "0.7rem" }}>...</span>}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleAvatarChange}
          />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: "1.1rem", color: "var(--echo-text)" }}>{user.username}</div>
          <div style={{ fontSize: "0.8rem", color: "var(--echo-text-secondary)", marginTop: "0.15rem" }}>
            {user.online ? (
              <span style={{ color: "var(--echo-online)" }}>● {statusLabel}</span>
            ) : (
              <span>● {statusLabel}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(true);
          }}
          title="Редактировать профиль"
          style={{
            padding: "0.5rem 0.9rem",
            borderRadius: "var(--echo-radius-sm)",
            border: "1px solid var(--echo-border-accent)",
            background: "var(--echo-accent-dim)",
            color: "var(--echo-accent)",
            fontWeight: 600,
            fontSize: "0.85rem",
            cursor: "pointer"
          }}
        >
          ⚙
        </button>
        <span
          style={{
            fontSize: "0.85rem",
            color: "var(--echo-text-muted)",
            transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform var(--echo-transition)"
          }}
        >
          ▼
        </span>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div style={{ padding: "1rem 1.25rem", animation: "echo-fade-in 0.2s ease-out" }}>
          <div style={{ fontSize: "0.8rem", color: "var(--echo-text-secondary)", marginBottom: "0.75rem" }}>
            {user.email}
          </div>

          <div style={{ display: "flex", gap: "0.65rem", marginBottom: "1rem" }}>
            <StatBadge label="Чаты" value={stats.totalChats} />
            <StatBadge label="Закреп." value={stats.pinnedChats} />
            <StatBadge label="Непрочит." value={stats.unreadCount} accent />
          </div>

          {(feedback || error) && (
            <div
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "var(--echo-radius-sm)",
                fontSize: "0.85rem",
                marginBottom: "0.75rem",
                background: error ? "var(--echo-error-dim)" : "rgba(52, 211, 153, 0.1)",
                color: error ? "#fca5a5" : "#86efac",
                border: `1px solid ${error ? "rgba(248,113,113,0.15)" : "rgba(52,211,153,0.15)"}`
              }}
            >
              {error ?? feedback}
            </div>
          )}

          <div
            style={{
              fontSize: "0.88rem",
              color: "var(--echo-text)",
              lineHeight: 1.5,
              marginBottom: "1rem"
            }}
          >
            {user.bio && user.bio.trim() ? user.bio : "Добавьте описание в настройках"}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: "100%",
              padding: "0.55rem 1rem",
              borderRadius: "var(--echo-radius-sm)",
              border: "1px solid rgba(248,113,113,0.15)",
              background: "var(--echo-error-dim)",
              color: "var(--echo-error)",
              fontWeight: 600,
              fontSize: "0.88rem",
              cursor: "pointer"
            }}
          >
            Выйти
          </button>
        </div>
      )}

      {modalOpen && (
        <ProfileEditModal
          user={user}
          onClose={() => setModalOpen(false)}
          onUpdate={onUpdate}
          onUploadAvatar={onUploadAvatar}
        />
      )}
    </div>
  );
};

const StatBadge = ({ label, value, accent }: { label: string; value: number; accent?: boolean }) => (
  <div
    style={{
      flex: 1,
      padding: "0.5rem 0.6rem",
      borderRadius: "var(--echo-radius-sm)",
      background: accent ? "var(--echo-error-dim)" : "var(--echo-accent-dim)",
      border: `1px solid ${accent ? "rgba(248,113,113,0.1)" : "var(--echo-glass-border)"}`,
      textAlign: "center"
    }}
  >
    <div style={{ fontSize: "1rem", fontWeight: 700, color: accent ? "var(--echo-error)" : "var(--echo-accent)" }}>
      {value}
    </div>
    <div style={{ fontSize: "0.7rem", color: "var(--echo-text-secondary)" }}>{label}</div>
  </div>
);

export default ProfileCard;
