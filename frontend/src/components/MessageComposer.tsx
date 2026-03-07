import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { useVideoRecorder } from "../hooks/useVideoRecorder";

interface EditingMessage {
  id: number;
  chat_id: number;
  content: string;
}

interface MessageComposerProps {
  onSend: (message: string) => void;
  onSendVoice?: (blob: Blob, durationSec: number) => void;
  onSendVideoNote?: (blob: Blob, durationSec: number) => void;
  videoNoteRateLimitReached?: boolean;
  onSendFile?: (file: File) => void;
  disabled?: boolean;
  editingMessage?: EditingMessage | null;
  onEditSubmit?: (messageId: number, chatId: number, content: string) => void;
  onCancelEdit?: () => void;
}

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      resolve(typeof result === "string" ? result : "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const MessageComposer = ({
  onSend,
  onSendVoice,
  onSendVideoNote,
  videoNoteRateLimitReached = false,
  onSendFile,
  disabled = false,
  editingMessage = null,
  onEditSubmit,
  onCancelEdit
}: MessageComposerProps) => {
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const fileList = Array.from(e.target.files ?? []);
      e.target.value = "";
      if (fileList.length > 0 && onSendFile) {
        for (const file of fileList) {
          onSendFile(file);
        }
      }
    },
    [onSendFile]
  );

  const handleVoiceResult = useCallback(
    async (blob: Blob, durationSec: number) => {
      if (onSendVoice) {
        onSendVoice(blob, durationSec);
      } else {
        const data = await blobToBase64(blob);
        const payload = JSON.stringify({
          type: "voice",
          data,
          duration: durationSec
        });
        onSend(payload);
      }
    },
    [onSend, onSendVoice]
  );

  const { isRecording, durationFormatted, start, stop, cancel } = useVoiceRecorder({
    onResult: handleVoiceResult
  });

  const handleVideoNoteResult = useCallback(
    (blob: Blob, durationSec: number) => {
      if (onSendVideoNote) onSendVideoNote(blob, durationSec);
    },
    [onSendVideoNote]
  );

  const {
    isRecording: isRecordingVideo,
    duration: videoDuration,
    durationFormatted: videoDurationFormatted,
    previewStream,
    maxDurationSec: videoMaxDurationSec,
    start: startVideo,
    stop: stopVideo,
    cancel: cancelVideo
  } = useVideoRecorder({
    onResult: handleVideoNoteResult
  });

  useEffect(() => {
    if (videoPreviewRef.current && previewStream) {
      videoPreviewRef.current.srcObject = previewStream;
    }
  }, [previewStream]);

  useEffect(() => {
    if (editingMessage) {
      setMessage(editingMessage.content);
    } else {
      setMessage("");
    }
  }, [editingMessage]);

  const isEditing = Boolean(editingMessage);
  const canUseVoice = !isEditing && !disabled;
  const canUseVideoNote = !isEditing && !disabled && !videoNoteRateLimitReached;
  const canAttach = !isEditing && !disabled && Boolean(onSendFile);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    if (isEditing && editingMessage && onEditSubmit) {
      onEditSubmit(editingMessage.id, editingMessage.chat_id, trimmed);
      onCancelEdit?.();
      setMessage("");
    } else {
      onSend(trimmed);
      setMessage("");
    }
  };

  /* ── Video recording UI ── */
  if (isRecordingVideo) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "1.25rem",
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(20px)",
          borderRadius: "var(--echo-radius-lg)",
          padding: "1rem 1.15rem",
          minWidth: 0,
          border: "1px solid var(--echo-border-accent)",
          boxShadow: "var(--echo-shadow), var(--echo-glow)"
        }}
      >
        <div
          style={{
            width: 140,
            height: 140,
            borderRadius: "50%",
            overflow: "hidden",
            background: "var(--echo-bg-deep)",
            border: "3px solid rgba(var(--echo-accent-rgb), 0.4)",
            flexShrink: 0,
            position: "relative",
            animation: "echo-pulse 2s ease-in-out infinite"
          }}
        >
          <video
            ref={videoPreviewRef}
            autoPlay
            playsInline
            muted
            style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
          />
          <div
            style={{
              position: "absolute",
              bottom: 4,
              left: "50%",
              transform: "translateX(-50%)",
              background: "rgba(0,0,0,0.65)",
              backdropFilter: "blur(4px)",
              borderRadius: 8,
              padding: "0.2rem 0.5rem",
              fontSize: "0.72rem",
              color: "var(--echo-text)",
              fontWeight: 600
            }}
          >
            {videoDurationFormatted} / {Math.floor(videoMaxDurationSec / 60)}:00
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <span style={{ color: "var(--echo-text-secondary)", fontSize: "0.82rem" }}>Видеосообщение</span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={cancelVideo}
              style={{
                padding: "0.5rem 1rem",
                borderRadius: "var(--echo-radius)",
                border: "1px solid var(--echo-border)",
                background: "transparent",
                color: "var(--echo-text-secondary)",
                fontWeight: 600,
                cursor: "pointer",
                fontSize: "0.88rem"
              }}
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={stopVideo}
              style={{
                padding: "0.5rem 1rem",
                borderRadius: "var(--echo-radius)",
                border: "none",
                background: "var(--echo-accent-button)",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
                fontSize: "0.88rem",
                boxShadow: "var(--echo-glow-accent)"
              }}
            >
              Отправить
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── Voice recording UI ── */
  if (isRecording) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.6rem",
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(20px)",
          borderRadius: "var(--echo-radius-lg)",
          padding: "0.6rem 0.75rem",
          minWidth: 0,
          border: "1px solid rgba(248,113,113,0.2)",
          boxShadow: "var(--echo-shadow)"
        }}
      >
        {/* Sound wave bars */}
        <div style={{ display: "flex", gap: 2, alignItems: "center", height: 20, padding: "0 0.25rem" }}>
          {[0.3, 0.6, 1, 0.7, 0.4, 0.8, 0.5].map((d, i) => (
            <div
              key={i}
              style={{
                width: 3,
                height: "100%",
                borderRadius: 2,
                background: "var(--echo-error)",
                animation: `echo-sound-bar ${0.5 + d * 0.4}s ease-in-out infinite ${d * 0.1}s`,
                transformOrigin: "center",
                opacity: 0.7
              }}
            />
          ))}
        </div>
        <span style={{ color: "var(--echo-error)", fontSize: "0.92rem", fontWeight: 600 }}>
          {durationFormatted}
        </span>
        <button
          type="button"
          onClick={cancel}
          style={{
            padding: "0.5rem 1rem",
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
          type="button"
          onClick={stop}
          style={{
            padding: "0.5rem 1rem",
            borderRadius: "var(--echo-radius)",
            border: "none",
            background: "var(--echo-accent-button)",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
            boxShadow: "var(--echo-glow-accent)"
          }}
        >
          Отправить
        </button>
      </div>
    );
  }

  /* ── Normal composer ── */
  const hasText = message.trim().length > 0;
  const showSendButton = isEditing || hasText;

  const iconBtnStyle = {
    padding: "0.6rem",
    borderRadius: "var(--echo-radius)",
    border: "1px solid var(--echo-glass-border)",
    cursor: "pointer" as const,
    display: "flex" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    flexShrink: 0,
    backdropFilter: "blur(8px)",
    transition: "all var(--echo-transition)"
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.5rem",
        background: "var(--echo-glass-strong)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderRadius: "var(--echo-radius-lg)",
        padding: "0.55rem 0.7rem",
        minWidth: 0,
        width: "100%",
        border: "1px solid var(--echo-glass-border)",
        boxShadow: "var(--echo-shadow), var(--echo-glow)"
      }}
    >
      {canAttach && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={handleFileSelect}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Прикрепить файл"
            style={{ ...iconBtnStyle, background: "var(--echo-glass)", color: "var(--echo-text-secondary)" }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z"/>
            </svg>
          </button>
        </>
      )}
      <textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder={isEditing ? "Редактирование сообщения..." : "Напишите сообщение..."}
        disabled={disabled}
        rows={1}
        style={{
          flex: "1 1 0",
          minWidth: 0,
          resize: "none",
          background: "var(--echo-glass)",
          borderRadius: "var(--echo-radius)",
          border: "1px solid var(--echo-glass-border)",
          color: "var(--echo-text)",
          fontSize: "0.95rem",
          fontFamily: "inherit",
          outline: "none",
          padding: "0.6rem 0.75rem",
          minHeight: "2.5rem",
          transition: "border-color var(--echo-transition), box-shadow var(--echo-transition)"
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && isEditing) {
            event.preventDefault();
            onCancelEdit?.();
            setMessage("");
            return;
          }
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            const trimmed = message.trim();
            if (!trimmed) return;
            if (isEditing && editingMessage && onEditSubmit) {
              onEditSubmit(editingMessage.id, editingMessage.chat_id, trimmed);
              onCancelEdit?.();
              setMessage("");
            } else {
              onSend(trimmed);
              setMessage("");
            }
          }
        }}
      />
      {isEditing && onCancelEdit && (
        <button
          type="button"
          onClick={() => {
            onCancelEdit();
            setMessage("");
          }}
          style={{
            padding: "0.6rem 1rem",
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
      )}
      {showSendButton ? (
        <button
          type="submit"
          disabled={disabled || (isEditing ? message.trim().length === 0 : false)}
          title={isEditing ? "Сохранить" : "Отправить"}
          style={{
            padding: "0.6rem",
            borderRadius: "var(--echo-radius)",
            border: "none",
            background:
              disabled || (isEditing && message.trim().length === 0)
                ? "rgba(var(--echo-accent-rgb), 0.1)"
                : "var(--echo-accent-button)",
            color: "#fff",
            cursor: disabled || (isEditing && message.trim().length === 0) ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow:
              disabled || (isEditing && message.trim().length === 0)
                ? "none"
                : "var(--echo-glow-accent)",
            transition: "all var(--echo-transition-fast)"
          }}
        >
          {disabled ? (
            "..."
          ) : isEditing ? (
            "Сохранить"
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          )}
        </button>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexShrink: 0 }}>
          {canUseVoice && (
            <button
              type="button"
              onClick={start}
              title="Голосовое сообщение"
              style={{ ...iconBtnStyle, background: "var(--echo-accent-dim)", color: "var(--echo-accent)" }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
              </svg>
            </button>
          )}
          {canUseVideoNote && (
            <button
              type="button"
              onClick={startVideo}
              title="Видеосообщение (кружок)"
              aria-label="Записать видеосообщение"
              style={{ ...iconBtnStyle, background: "rgba(129,140,248,0.1)", color: "var(--echo-accent-indigo)" }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M18 10.48V6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4.48l4 3.98v-11l-4 3.98zm-2-.79V18H4V6h12v3.69z" />
              </svg>
            </button>
          )}
        </div>
      )}
    </form>
  );
};

export default MessageComposer;
