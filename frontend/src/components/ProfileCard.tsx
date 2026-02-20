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

  const baseStyles = {
    card: {
      background: "rgba(15, 23, 42, 0.9)",
      borderRadius: "20px",
      border: "1px solid rgba(148, 163, 184, 0.15)",
      overflow: "hidden",
      boxShadow: "0 4px 24px rgba(0,0,0,0.2)"
    },
    header: {
      padding: "1rem 1.25rem",
      display: "flex" as const,
      alignItems: "center" as const,
      gap: "1rem",
      cursor: "pointer" as const,
      borderBottom: expanded ? "1px solid rgba(148, 163, 184, 0.12)" : "none"
    },
    btn: {
      padding: "0.5rem 1rem",
      borderRadius: "10px",
      border: "none",
      fontWeight: 600 as const,
      fontSize: "0.9rem",
      cursor: "pointer" as const
    }
  };

  return (
    <div style={baseStyles.card}>
      <div
        style={baseStyles.header}
        onClick={() => setExpanded((e) => !e)}
        onKeyDown={(e) => e.key === "Enter" && setExpanded((x) => !x)}
        role="button"
        tabIndex={0}
      >
        <div
          style={{ position: "relative" }}
          onClick={(e) => e.stopPropagation()}
        >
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
            {avatarUploading && (
              <span style={{ color: "#fff", fontSize: "0.7rem" }}>...</span>
            )}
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
          <div style={{ fontWeight: 600, fontSize: "1.1rem", color: "#f8fafc" }}>{user.username}</div>
          <div style={{ fontSize: "0.8rem", color: "#94a3b8", marginTop: "0.15rem" }}>
            {user.online ? (
              <span style={{ color: "#34d399" }}>● {statusLabel}</span>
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
            ...baseStyles.btn,
            background: "rgba(59, 130, 246, 0.2)",
            color: "#60a5fa"
          }}
        >
          ⚙
        </button>
        <span
          style={{
            fontSize: "0.85rem",
            color: "#64748b",
            transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s"
          }}
        >
          ▼
        </span>
      </div>

      {expanded && (
        <div style={{ padding: "1rem 1.25rem", borderTop: "1px solid rgba(148, 163, 184, 0.08)" }}>
          <div style={{ fontSize: "0.8rem", color: "#94a3b8", marginBottom: "0.75rem" }}>{user.email}</div>

          <div
            style={{
              display: "flex",
              gap: "0.75rem",
              marginBottom: "1rem"
            }}
          >
            <StatBadge label="Чаты" value={stats.totalChats} />
            <StatBadge label="Закреп." value={stats.pinnedChats} />
            <StatBadge label="Непрочит." value={stats.unreadCount} accent />
          </div>

          {(feedback || error) && (
            <div
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: "8px",
                fontSize: "0.85rem",
                marginBottom: "0.75rem",
                background: error ? "rgba(239, 68, 68, 0.15)" : "rgba(34, 197, 94, 0.15)",
                color: error ? "#fca5a5" : "#86efac"
              }}
            >
              {error ?? feedback}
            </div>
          )}

          <div
            style={{
              fontSize: "0.9rem",
              color: "#e2e8f0",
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
              ...baseStyles.btn,
              width: "100%",
              background: "rgba(239, 68, 68, 0.15)",
              color: "#f87171"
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
      padding: "0.5rem 0.65rem",
      borderRadius: "10px",
      background: accent ? "rgba(248, 113, 113, 0.12)" : "rgba(59, 130, 246, 0.1)",
      textAlign: "center" as const
    }}
  >
    <div style={{ fontSize: "1rem", fontWeight: 700, color: accent ? "#f87171" : "#60a5fa" }}>{value}</div>
    <div style={{ fontSize: "0.7rem", color: "#94a3b8" }}>{label}</div>
  </div>
);

export default ProfileCard;
