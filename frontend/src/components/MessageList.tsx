import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { MessageWithStatus } from "../types/api";
import { formatDateTime } from "../utils/datetime";
import { formatAttachmentSize, isFileMessage, parseFileMessage } from "../utils/attachment";
import { isVoiceMessage, parseVoiceMessage } from "../utils/voice";
import { isVideoNoteMessage, parseVideoNoteMessage } from "../utils/videoNote";
import { resolveMediaUrl } from "../services/api";
import Avatar from "./Avatar";

interface MessageListProps {
  messages: MessageWithStatus[];
  currentUserId: number;
  memberName: (userId: number) => string;
  memberAvatar: (userId: number) => string | null | undefined;
  onEditMessage?: (message: MessageWithStatus) => void;
  onDeleteMessage?: (message: MessageWithStatus) => void;
}

const formatVoiceDuration = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const isValidDuration = (d: number): boolean =>
  Number.isFinite(d) && d > 0 && d < 24 * 3600;

const VoiceMessageBubble = ({ content }: { content: string }) => {
  const parsed = parseVoiceMessage(content);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => parsed?.duration ?? 0);

  const safeDuration = isValidDuration(duration)
    ? duration
    : (parsed?.duration && parsed.duration > 0 ? parsed.duration : 0);
  if (!parsed?.data) return <span style={{ color: "#94a3b8" }}>Голосовое сообщение</span>;

  useEffect(() => {
    if (!playing || !audioRef.current || safeDuration <= 0) return;
    const audio = audioRef.current;
    let rafId: number;
    let lastUpdate = 0;

    const tick = () => {
      const t = audio.currentTime;
      if (Date.now() - lastUpdate >= 50) {
        lastUpdate = Date.now();
        setCurrentTime(t);
      }
      if (audio.ended) return;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, safeDuration]);

  const handleEnded = () => {
    setPlaying(false);
    setCurrentTime(0);
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const d = audioRef.current.duration;
      if (isValidDuration(d)) setDuration(d);
    }
  };

  const handleCanPlay = () => {
    if (audioRef.current && safeDuration <= 0) {
      const d = audioRef.current.duration;
      if (isValidDuration(d)) setDuration(d);
    }
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
    } else {
      void audioRef.current.play();
    }
    setPlaying(!playing);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || safeDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = pct * safeDuration;
    audioRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const showTime = playing || currentTime > 0 ? currentTime : safeDuration;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", minWidth: 140 }}>
      <audio
        ref={audioRef}
        src={parsed.data}
        onEnded={handleEnded}
        onLoadedMetadata={handleLoadedMetadata}
        onCanPlay={handleCanPlay}
      />
      <button
        type="button"
        onClick={togglePlay}
        style={{
          width: 40,
          height: 40,
          borderRadius: "50%",
          border: "1px solid rgba(var(--echo-accent-rgb), 0.2)",
          background: "rgba(var(--echo-accent-rgb), 0.12)",
          color: "var(--echo-accent)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0
        }}
      >
        {playing ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "0.35rem" }}>
        <div
          role="progressbar"
          aria-valuenow={currentTime}
          aria-valuemin={0}
          aria-valuemax={safeDuration}
          style={{
            height: 6,
            borderRadius: 3,
            background: "rgba(var(--echo-accent-rgb), 0.15)",
            overflow: "hidden",
            cursor: "pointer"
          }}
          onClick={handleSeek}
        >
          <div
            style={{
              width: `${progressPct}%`,
              height: "100%",
              background: "var(--echo-accent)",
              borderRadius: 3,
              transition: "width 0.08s linear"
            }}
          />
        </div>
        <span style={{ fontSize: "0.75rem", color: "rgba(248,250,252,0.9)" }}>
          {formatVoiceDuration(showTime)}
        </span>
      </div>
    </div>
  );
};

const VideoNoteMessageBubble = ({ content }: { content: string }) => {
  const parsed = parseVideoNoteMessage(content);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() => parsed?.duration ?? 0);

  const href = parsed?.url ? resolveMediaUrl(parsed.url) ?? parsed.url : null;

  useEffect(() => {
    if (!playing || !videoRef.current) return;
    const video = videoRef.current;
    let rafId: number;
    const tick = () => {
      if (videoRef.current) {
        setCurrentTime(videoRef.current.currentTime);
        if (!videoRef.current.ended) rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const handleEnded = () => {
    setPlaying(false);
    setCurrentTime(0);
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
      setDuration(videoRef.current.duration);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (playing) {
      videoRef.current.pause();
    } else {
      void videoRef.current.play();
    }
    setPlaying(!playing);
  };

  const safeDuration = Math.max(0, duration);
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  if (!parsed?.url || !href) return <span style={{ color: "#94a3b8" }}>Видеосообщение</span>;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
      <div
        style={{
          width: 200,
          height: 200,
          position: "relative",
          flexShrink: 0,
          clipPath: "circle(50%)",
          border: "2px solid var(--echo-border-accent)",
          borderRadius: "50%"
        }}
      >
        <video
          ref={videoRef}
          src={href}
          playsInline
          onEnded={handleEnded}
          onLoadedMetadata={handleLoadedMetadata}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            objectFit: "cover"
          }}
        />
        <button
          type="button"
          onClick={togglePlay}
          style={{
            position: "absolute",
            inset: 0,
            margin: "auto",
            width: 56,
            height: 56,
            borderRadius: "50%",
            border: "none",
            background: "rgba(0,0,0,0.55)",
            color: "#f8fafc",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          {playing ? (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          ) : (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>
        {playing && (() => {
          const r = 96;
          const circ = 2 * Math.PI * r;
          const offset = circ - (circ * progressPct) / 100;
          return (
            <svg
              width="200"
              height="200"
              viewBox="0 0 200 200"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                transform: "rotate(-90deg)"
              }}
            >
              <circle
                cx="100"
                cy="100"
                r={r}
                fill="none"
                stroke="rgba(56, 189, 248, 0.8)"
                strokeWidth="4"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset 0.15s linear" }}
              />
            </svg>
          );
        })()}
      </div>
      <span style={{ fontSize: "0.75rem", color: "rgba(248,250,252,0.8)" }}>
        {formatVoiceDuration(playing || currentTime > 0 ? currentTime : safeDuration)}
        {safeDuration > 0 ? ` / ${formatVoiceDuration(safeDuration)}` : ""}
      </span>
    </div>
  );
};

const FileMessageBubble = ({ content }: { content: string }) => {
  const parsed = parseFileMessage(content);
  if (!parsed?.url) return <span style={{ color: "#94a3b8" }}>Файл</span>;

  const href = resolveMediaUrl(parsed.url) ?? parsed.url;
  const isImage = parsed.mime_type?.startsWith("image/");

  if (isImage) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={{ display: "block", borderRadius: 12, overflow: "hidden", maxWidth: 320 }}
      >
        <img
          src={href}
          alt={parsed.filename}
          style={{
            display: "block",
            maxWidth: "100%",
            maxHeight: 320,
            objectFit: "contain",
            borderRadius: 12
          }}
        />
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      download={parsed.filename}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
        padding: "0.5rem 0.75rem",
        background: "var(--echo-glass)",
        backdropFilter: "blur(8px)",
        borderRadius: "var(--echo-radius-sm)",
        border: "1px solid var(--echo-glass-border)",
        color: "var(--echo-text)",
        textDecoration: "none",
        fontSize: "0.88rem",
        maxWidth: 280
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
      </svg>
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {parsed.filename}
      </span>
      {parsed.size != null && (
        <span style={{ fontSize: "0.75rem", color: "rgba(248,250,252,0.7)" }}>
          {formatAttachmentSize(parsed.size)}
        </span>
      )}
    </a>
  );
};

const getStatusLabel = (message: MessageWithStatus, currentUserId: number): string | null => {
  const recipientStatuses = message.statuses.filter((status) => status.user_id !== currentUserId);
  if (recipientStatuses.length === 0) return null;
  const allRead = recipientStatuses.every((status) => status.status === "read");
  if (allRead) return "Прочитано";
  const anyDelivered = recipientStatuses.some((status) => status.status === "delivered");
  if (anyDelivered) return "Доставлено";
  return "Отправлено";
};

const MessageList = ({
  messages,
  currentUserId,
  memberName,
  memberAvatar,
  onEditMessage,
  onDeleteMessage
}: MessageListProps) => {
  const groupedMessages = useMemo(() => messages, [messages]);
  const [contextMenu, setContextMenu] = useState<{
    message: MessageWithStatus;
    x: number;
    y: number;
  } | null>(null);

  const closeMenu = useCallback(() => setContextMenu(null), []);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, message: MessageWithStatus) => {
      if (message.sender_id !== currentUserId) return;
      e.preventDefault();
      setContextMenu({ message, x: e.clientX, y: e.clientY });
    },
    [currentUserId]
  );

  const canEditMessage = useCallback(
    (m: MessageWithStatus) =>
      m.sender_id === currentUserId &&
      !isVoiceMessage(m.content) &&
      !isVideoNoteMessage(m.content) &&
      !isFileMessage(m.content),
    [currentUserId]
  );

  const handleEdit = useCallback(
    (message: MessageWithStatus) => {
      closeMenu();
      onEditMessage?.(message);
    },
    [closeMenu, onEditMessage]
  );

  const handleDelete = useCallback(
    (message: MessageWithStatus) => {
      closeMenu();
      onDeleteMessage?.(message);
    },
    [closeMenu, onDeleteMessage]
  );

  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [contextMenu, closeMenu]);

  const CONTEXT_MENU_WIDTH = 165;
  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 400;
  const contextMenuLeft = contextMenu
    ? Math.max(
        8,
        Math.min(
          viewportWidth - CONTEXT_MENU_WIDTH - 8,
          viewportWidth - contextMenu.x >= CONTEXT_MENU_WIDTH
            ? contextMenu.x
            : contextMenu.x - CONTEXT_MENU_WIDTH
        )
      )
    : 8;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {contextMenu && (
        <>
          <div
            role="presentation"
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 1000
            }}
            onClick={closeMenu}
          />
          <div
            style={{
              position: "fixed",
              left: contextMenuLeft,
              top: contextMenu.y,
              zIndex: 1001,
              background: "var(--echo-glass-strong)",
              backdropFilter: "blur(20px)",
              border: "1px solid var(--echo-glass-border)",
              borderRadius: "var(--echo-radius)",
              padding: "0.35rem",
              boxShadow: "var(--echo-shadow-lg), var(--echo-glow)",
              display: "flex",
              flexDirection: "column",
              gap: "0.2rem",
              minWidth: 140
            }}
          >
            {canEditMessage(contextMenu.message) && (
            <button
              type="button"
              onClick={() => handleEdit(contextMenu.message)}
              style={{
                padding: "0.5rem 0.85rem",
                border: "none",
                borderRadius: "var(--echo-radius-sm)",
                background: "transparent",
                color: "var(--echo-text)",
                cursor: "pointer",
                fontSize: "0.88rem",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                transition: "background var(--echo-transition-fast)"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--echo-accent-dim)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              ✏️ Редактировать
            </button>
            )}
            <button
              type="button"
              onClick={() => handleDelete(contextMenu.message)}
              style={{
                padding: "0.5rem 0.85rem",
                border: "none",
                borderRadius: "var(--echo-radius-sm)",
                background: "transparent",
                color: "var(--echo-error)",
                cursor: "pointer",
                fontSize: "0.88rem",
                textAlign: "left",
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                transition: "background var(--echo-transition-fast)"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--echo-error-dim)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              🗑 Удалить
            </button>
          </div>
        </>
      )}
      {groupedMessages.map((message) => {
        const isOwn = message.sender_id === currentUserId;
        const statusLabel = isOwn ? getStatusLabel(message, currentUserId) : null;
        const senderName = memberName(message.sender_id);
        const bubbleBackground = isOwn
          ? "linear-gradient(135deg, rgba(var(--echo-accent-rgb), 0.12), rgba(99,102,241,0.08))"
          : "var(--echo-bubble-other)";
        const bubbleShadow = isOwn
          ? "var(--echo-glow), inset 0 0 0 1px var(--echo-bubble-own-border)"
          : "var(--echo-shadow-sm), inset 0 0 0 1px var(--echo-bubble-other-border)";
        const isVideoNote = isVideoNoteMessage(message.content);

        return (
          <div
            key={message.id}
            onContextMenu={isOwn ? (e) => handleContextMenu(e, message) : undefined}
            style={{
              display: "flex",
              flexDirection: isOwn ? "row-reverse" : "row",
              alignItems: "flex-end",
              gap: "0.75rem"
            }}
          >
            {!isOwn && (
              <Avatar
                src={memberAvatar(message.sender_id)}
                name={senderName}
                size={40}
              />
            )}
            <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <div
                style={{
                  background: isVideoNote ? "transparent" : bubbleBackground,
                  backdropFilter: isVideoNote ? "none" : "blur(12px)",
                  color: "var(--echo-text)",
                  borderRadius: isVideoNote ? "0" : "var(--echo-radius-lg)",
                  padding: isVideoNote ? "0" : "0.85rem 1.05rem",
                  alignSelf: isOwn ? "flex-end" : "flex-start",
                  borderTopRightRadius: isVideoNote ? "0" : (isOwn ? "6px" : "var(--echo-radius-lg)"),
                  borderTopLeftRadius: isVideoNote ? "0" : (isOwn ? "var(--echo-radius-lg)" : "6px"),
                  boxShadow: isVideoNote ? "none" : bubbleShadow,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  lineHeight: 1.45,
                  position: "relative",
                  overflow: isVideoNote ? "visible" : "hidden"
                }}
              >
                {!isOwn && !isVideoNote && (
                  <div style={{ fontSize: "0.78rem", color: "rgba(226, 232, 240, 0.85)", marginBottom: "0.2rem", fontWeight: 600 }}>
                    {senderName}
                  </div>
                )}
                {isVoiceMessage(message.content) ? (
                  <VoiceMessageBubble content={message.content} />
                ) : isVideoNoteMessage(message.content) ? (
                  <VideoNoteMessageBubble content={message.content} />
                ) : isFileMessage(message.content) ? (
                  <FileMessageBubble content={message.content} />
                ) : (
                  <div dangerouslySetInnerHTML={{ __html: message.content }} />
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.45rem",
                  justifyContent: isOwn ? "flex-end" : "flex-start",
                  color: "var(--echo-text-muted)",
                  fontSize: "0.72rem",
                  alignItems: "center"
                }}
              >
                <span>{formatDateTime(message.created_at)}</span>
                {statusLabel && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.25rem",
                      color: isOwn ? "var(--echo-accent)" : "var(--echo-text-muted)"
                    }}
                  >
                    {statusLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default MessageList;



