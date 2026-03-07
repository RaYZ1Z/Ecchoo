import { ChatSummary } from "../types/api";
import Avatar from "./Avatar";
import { fromNow } from "../utils/datetime";
import { isFileMessage } from "../utils/attachment";
import { isVoiceMessage } from "../utils/voice";
import { isVideoNoteMessage } from "../utils/videoNote";

interface ChatListProps {
  chats: ChatSummary[];
  pinnedChatIds: number[];
  currentUserId: number;
  selectedChatId: number | null;
  onSelect: (chatId: number) => void;
  onTogglePin: (chatId: number, shouldPin: boolean) => void;
}

const removeHtml = (value: string) => value.replace(/<[^>]+>/g, "");

function previewText(content: string): string {
  if (isVoiceMessage(content)) return "Голосовое сообщение";
  if (isVideoNoteMessage(content)) return "Видеосообщение";
  if (isFileMessage(content)) return "Файл";
  return removeHtml(content);
}

const SectionTitle = ({ label }: { label: string }) => (
  <div
    style={{
      fontSize: "0.72rem",
      fontWeight: 600,
      letterSpacing: "0.1em",
      textTransform: "uppercase",
      color: "var(--echo-text-muted)",
      padding: "0.5rem 0.75rem",
      display: "flex",
      alignItems: "center",
      gap: "0.5rem"
    }}
  >
    <span style={{
      flex: 1, height: 1,
      background: "linear-gradient(90deg, var(--echo-border-accent), transparent)"
    }} />
    {label}
    <span style={{
      flex: 1, height: 1,
      background: "linear-gradient(270deg, var(--echo-border-accent), transparent)"
    }} />
  </div>
);

const PinIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width={16}
    height={16}
    fill={filled ? "#fbbf24" : "none"}
    stroke={filled ? "#fbbf24" : "var(--echo-text-muted)"}
    strokeWidth={1.6}
  >
    <path d="M9 3 6.5 5.5l3 3L5 13l6 6 4.5-4.5 3 3L21 15l-6-6 2.5-2.5-2-2L12 7 9 4z" />
  </svg>
);

const ChatListItem = ({
  chat,
  isPinned,
  isSelected,
  currentUserId,
  onSelect,
  onTogglePin
}: {
  chat: ChatSummary;
  isPinned: boolean;
  isSelected: boolean;
  currentUserId: number;
  onSelect: (chatId: number) => void;
  onTogglePin: (chatId: number, shouldPin: boolean) => void;
}) => {
  const companion = chat.members.find((member) => member.id !== currentUserId) ?? chat.members[0];
  const lastMessage = chat.last_message;
  const previewSource = lastMessage ? previewText(lastMessage.content) : "";
  const maxPreviewLength = 70;
  const clippedPreview =
    previewSource.length > maxPreviewLength
      ? `${previewSource.slice(0, maxPreviewLength).trim()}…`
      : previewSource;
  const lastMessagePreview = lastMessage
    ? `${lastMessage.sender_id === currentUserId ? "Вы" : companion?.username ?? ""}: ${clippedPreview}`
    : "Нет сообщений";

  return (
    <div
      style={{
        position: "relative",
        borderRadius: "var(--echo-radius)",
        overflow: "hidden",
        transition: "transform var(--echo-transition-fast)"
      }}
    >
      <button
        onClick={() => onSelect(chat.id)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          width: "100%",
          border: "none",
          borderRadius: "var(--echo-radius)",
          padding: "0.8rem 0.9rem",
          cursor: "pointer",
          textAlign: "left",
          background: isSelected
            ? "var(--echo-accent-dim)"
            : "transparent",
          boxShadow: isSelected ? "inset 0 0 0 1px var(--echo-border-accent), var(--echo-glow)" : "none",
          transition: "all var(--echo-transition)"
        }}
      >
        <Avatar
          src={companion?.avatar_url}
          name={companion?.username ?? "Чат"}
          online={companion?.online}
          size={46}
        />
        <div style={{ flex: 1, overflow: "hidden" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "0.75rem",
              marginBottom: "0.3rem"
            }}
          >
            <span
              style={{
                color: "var(--echo-text)",
                fontWeight: 600,
                fontSize: "0.95rem",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap"
              }}
            >
              {companion?.username ?? `Чат #${chat.id}`}
            </span>
            {lastMessage && (
              <span style={{ color: "var(--echo-text-muted)", fontSize: "0.75rem", whiteSpace: "nowrap" }}>
                {fromNow(lastMessage.created_at)}
              </span>
            )}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "0.75rem"
            }}
          >
            <span
              style={{
                color: "var(--echo-text-secondary)",
                fontSize: "0.85rem",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap"
              }}
            >
              {lastMessagePreview}
            </span>
            {chat.unread_count > 0 && (
              <span
                style={{
                  minWidth: "1.5rem",
                  padding: "0.15rem 0.5rem",
                  borderRadius: "999px",
                  background: "var(--echo-accent-button)",
                  color: "#fff",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  textAlign: "center",
                  animation: "echo-badge-pulse 2s ease-in-out infinite",
                  boxShadow: "0 0 12px rgba(var(--echo-accent-rgb), 0.3)"
                }}
              >
                {chat.unread_count}
              </span>
            )}
          </div>
        </div>
      </button>
      <button
        onClick={(event) => {
          event.stopPropagation();
          onTogglePin(chat.id, !isPinned);
        }}
        title={isPinned ? "Открепить чат" : "Закрепить чат"}
        style={{
          position: "absolute",
          top: "0.55rem",
          right: "0.6rem",
          width: "1.6rem",
          height: "1.6rem",
          borderRadius: "999px",
          border: "none",
          background: "var(--echo-glass)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          transition: "background var(--echo-transition)",
          opacity: isPinned ? 1 : 0.6
        }}
      >
        <PinIcon filled={isPinned} />
      </button>
    </div>
  );
};

const ChatList = ({ chats, pinnedChatIds, currentUserId, selectedChatId, onSelect, onTogglePin }: ChatListProps) => {
  if (chats.length === 0) {
    return (
      <div
        style={{
          color: "var(--echo-text-secondary)",
          textAlign: "center",
          padding: "2rem 1rem"
        }}
      >
        У вас пока нет диалогов. Создайте новый чат!
      </div>
    );
  }

  const pinnedSet = new Set(pinnedChatIds);
  const pinned = chats.filter((chat) => pinnedSet.has(chat.id));
  const recent = chats.filter((chat) => !pinnedSet.has(chat.id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
      {pinned.length > 0 && (
        <>
          <SectionTitle label="Закреплённые" />
          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            {pinned.map((chat) => (
              <ChatListItem
                key={`pinned-${chat.id}`}
                chat={chat}
                isPinned
                isSelected={chat.id === selectedChatId}
                currentUserId={currentUserId}
                onSelect={onSelect}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </>
      )}

      {recent.length > 0 && (
        <>
          {pinned.length > 0 && <SectionTitle label="Недавние" />}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            {recent.map((chat) => (
              <ChatListItem
                key={`recent-${chat.id}`}
                chat={chat}
                isPinned={false}
                isSelected={chat.id === selectedChatId}
                currentUserId={currentUserId}
                onSelect={onSelect}
                onTogglePin={onTogglePin}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default ChatList;
