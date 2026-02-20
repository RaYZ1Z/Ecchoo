import { ChatSummary } from "../types/api";
import Avatar from "./Avatar";
import { fromNow } from "../utils/datetime";

interface ChatListProps {
  chats: ChatSummary[];
  pinnedChatIds: number[];
  currentUserId: number;
  selectedChatId: number | null;
  onSelect: (chatId: number) => void;
  onTogglePin: (chatId: number, shouldPin: boolean) => void;
}

const removeHtml = (value: string) => value.replace(/<[^>]+>/g, "");

const SectionTitle = ({ label }: { label: string }) => (
  <div
    style={{
      fontSize: "0.78rem",
      fontWeight: 600,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#64748b",
      padding: "0.5rem 0.75rem"
    }}
  >
    {label}
  </div>
);

const PinIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    width={18}
    height={18}
    fill={filled ? "#facc15" : "none"}
    stroke={filled ? "#facc15" : "#94a3b8"}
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
  const previewSource = lastMessage ? removeHtml(lastMessage.content) : "";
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
        borderRadius: "18px",
        overflow: "hidden",
        transition: "transform 0.1s ease"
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
          borderRadius: "18px",
          padding: "0.85rem 0.95rem",
          cursor: "pointer",
          textAlign: "left",
          background: isSelected ? "rgba(37, 99, 235, 0.18)" : "transparent",
          boxShadow: isSelected ? "0 10px 25px rgba(15,23,42,0.45)" : "none",
          transition: "background 0.2s ease, box-shadow 0.2s ease"
        }}
      >
        <Avatar
          src={companion?.avatar_url}
          name={companion?.username ?? "Чат"}
          online={companion?.online}
          size={48}
        />
        <div style={{ flex: 1, overflow: "hidden" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "0.75rem",
              marginBottom: "0.35rem"
            }}
          >
            <span
              style={{
                color: "#e2e8f0",
                fontWeight: 600,
                fontSize: "1rem",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap"
              }}
            >
              {companion?.username ?? `Чат #${chat.id}`}
            </span>
            {lastMessage && (
              <span style={{ color: "#64748b", fontSize: "0.78rem", whiteSpace: "nowrap" }}>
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
                color: "#94a3b8",
                fontSize: "0.88rem",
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
                  minWidth: "1.6rem",
                  padding: "0.2rem 0.55rem",
                  borderRadius: "999px",
                  background: "#2563eb",
                  color: "#f8fafc",
                  fontSize: "0.76rem",
                  fontWeight: 600,
                  textAlign: "center"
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
          top: "0.6rem",
          right: "0.7rem",
          width: "1.75rem",
          height: "1.75rem",
          borderRadius: "999px",
          border: "none",
          background: "rgba(15, 23, 42, 0.7)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          transition: "background 0.2s ease"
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
          color: "#94a3b8",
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
    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {pinned.length > 0 && (
        <>
          <SectionTitle label="Закреплённые" />
          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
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
          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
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
