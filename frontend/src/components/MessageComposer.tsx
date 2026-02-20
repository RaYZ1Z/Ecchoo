import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { useVoiceRecorder } from "../hooks/useVoiceRecorder";

interface EditingMessage {
  id: number;
  chat_id: number;
  content: string;
}

interface MessageComposerProps {
  onSend: (message: string) => void;
  onSendVoice?: (blob: Blob, durationSec: number) => void;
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
  onSendFile,
  disabled = false,
  editingMessage = null,
  onEditSubmit,
  onCancelEdit
}: MessageComposerProps) => {
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    if (editingMessage) {
      setMessage(editingMessage.content);
    } else {
      setMessage("");
    }
  }, [editingMessage]);

  const isEditing = Boolean(editingMessage);
  const canUseVoice = !isEditing && !disabled;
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

  if (isRecording) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.6rem",
          background: "rgba(15, 23, 42, 0.88)",
          borderRadius: "20px",
          padding: "0.6rem 0.75rem",
          minWidth: 0,
          border: "1px solid rgba(248, 113, 113, 0.4)",
          boxShadow: "0 18px 38px rgba(2, 6, 23, 0.45)"
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: "#f87171",
            animation: "pulse 1s ease-in-out infinite"
          }}
        />
        <span style={{ color: "#f87171", fontSize: "0.95rem", fontWeight: 600 }}>
          {durationFormatted}
        </span>
        <button
          type="button"
          onClick={cancel}
          style={{
            padding: "0.5rem 1rem",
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
          type="button"
          onClick={stop}
          style={{
            padding: "0.5rem 1rem",
            borderRadius: "14px",
            border: "none",
            background: "linear-gradient(135deg, #38bdf8, #2563eb)",
            color: "#f8fafc",
            fontWeight: 600,
            cursor: "pointer"
          }}
        >
          Отправить
        </button>
      </div>
    );
  }

  const hasText = message.trim().length > 0;
  const showSendButton = isEditing || hasText;

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.6rem",
        background: "rgba(15, 23, 42, 0.88)",
        borderRadius: "20px",
        padding: "0.6rem 0.75rem",
        minWidth: 0,
        border: "1px solid rgba(148, 163, 184, 0.18)",
        boxShadow: "0 18px 38px rgba(2, 6, 23, 0.45)"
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
            style={{
              padding: "0.65rem",
              borderRadius: "16px",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              background: "rgba(148, 163, 184, 0.12)",
              color: "#94a3b8",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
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
          flex: 1,
          minWidth: 0,
          resize: "none",
          background: "rgba(15, 23, 42, 0.4)",
          borderRadius: "14px",
          border: "1px solid rgba(148, 163, 184, 0.12)",
          color: "#f8fafc",
          fontSize: "1rem",
          fontFamily: "inherit",
          outline: "none",
          padding: "0.65rem 0.75rem",
          minHeight: "2.6rem",
          boxShadow: "inset 0 6px 12px rgba(15, 23, 42, 0.32)"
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
            padding: "0.65rem 1rem",
            borderRadius: "16px",
            border: "1px solid rgba(148, 163, 184, 0.3)",
            background: "transparent",
            color: "#94a3b8",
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
            padding: "0.65rem",
            borderRadius: "16px",
            border: "none",
            background:
              disabled || (isEditing && message.trim().length === 0)
                ? "rgba(37, 99, 235, 0.3)"
                : "linear-gradient(135deg, #38bdf8, #2563eb)",
            color: "#f8fafc",
            cursor: disabled || (isEditing && message.trim().length === 0) ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow:
              disabled || (isEditing && message.trim().length === 0)
                ? "none"
                : "0 18px 32px rgba(37, 99, 235, 0.35)",
            transition: "transform 0.1s ease"
          }}
        >
          {disabled ? (
            "..."
          ) : isEditing ? (
            "Сохранить"
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
            </svg>
          )}
        </button>
      ) : (
        canUseVoice && (
          <button
            type="button"
            onClick={start}
            title="Голосовое сообщение"
            style={{
              padding: "0.65rem",
              borderRadius: "16px",
              border: "1px solid rgba(148, 163, 184, 0.2)",
              background: "rgba(56, 189, 248, 0.12)",
              color: "#38bdf8",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
              <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
            </svg>
          </button>
        )
      )}
    </form>
  );
};

export default MessageComposer;
