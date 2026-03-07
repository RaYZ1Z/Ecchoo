import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";
import { useCall } from "../contexts/CallContext";
import { useSocket } from "../contexts/SocketContext";
import { useChatStore } from "../hooks/useChatStore";
import ProfileCard from "../components/ProfileCard";
import ChatList from "../components/ChatList";
import MessageList from "../components/MessageList";
import MessageComposer from "../components/MessageComposer";
import Avatar from "../components/Avatar";
import IncomingCallModal from "../components/IncomingCallModal";
import ActiveCallOverlay from "../components/ActiveCallOverlay";
import {
  createChat,
  deleteMessage as apiDeleteMessage,
  editMessage as apiEditMessage,
  getChats,
  getMessages,
  getUnreadCounts,
  searchUsers,
  sendFileMessage as apiSendFileMessage,
  sendVoiceMessage as apiSendVoiceMessage,
  sendVideoNoteMessage as apiSendVideoNoteMessage,
  updateProfile,
  uploadAvatar
} from "../services/api";
import { UserPublic } from "../types/api";
import { formatDateTime } from "../utils/datetime";

const DashboardPage = () => {
  const { user, logout, setUser } = useAuth();
  const { subscribeToChat, sendMessage, markRead, connected } = useSocket();
  const { startCall, callError, clearError } = useCall();
  const navigate = useNavigate();
  const { chatId: chatIdParam } = useParams<{ chatId?: string }>();

  const chats = useChatStore((state) => state.chats);
  const pinnedChatIds = useChatStore((state) => state.pinnedChatIds);
  const setChats = useChatStore((state) => state.setChats);
  const upsertChat = useChatStore((state) => state.upsertChat);
  const currentChatId = useChatStore((state) => state.currentChatId);
  const setCurrentChat = useChatStore((state) => state.setCurrentChat);
  const messagesByChat = useChatStore((state) => state.messages);
  const setMessages = useChatStore((state) => state.setMessages);
  const prependMessages = useChatStore((state) => state.prependMessages);
  const zeroUnread = useChatStore((state) => state.zeroUnread);
  const cursors = useChatStore((state) => state.cursors);
  const pinChat = useChatStore((state) => state.pinChat);
  const unpinChat = useChatStore((state) => state.unpinChat);
  const isPinned = useChatStore((state) => state.isPinned);
  const addMessage = useChatStore((state) => state.addMessage);
  const updateMessage = useChatStore((state) => state.updateMessage);
  const removeMessage = useChatStore((state) => state.removeMessage);

  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<UserPublic[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "conversation">("list");
  const [isWideLayout, setIsWideLayout] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 1200 : true));
  const [isNarrow, setIsNarrow] = useState(() => (typeof window !== "undefined" ? window.innerWidth < 768 : false));
  const [editingMessage, setEditingMessage] = useState<{
    id: number;
    chat_id: number;
    content: string;
  } | null>(null);

  const messageContainerRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const urlChatId = useMemo(() => {
    if (!chatIdParam) return null;
    const n = parseInt(chatIdParam, 10);
    return Number.isNaN(n) ? null : n;
  }, [chatIdParam]);

  useEffect(() => {
    setCurrentChat(urlChatId);
  }, [urlChatId, setCurrentChat]);

  const currentChat = useMemo(
    () => chats.find((chat) => chat.id === currentChatId),
    [chats, currentChatId]
  );
  const currentMessages = currentChatId ? messagesByChat[currentChatId] ?? [] : [];
  const currentCompanion = currentChat?.members.find((member) => member.id !== user?.id);
  const conversationPinned = currentChatId ? isPinned(currentChatId) : false;
  const otherMembersCount = currentChat?.members?.filter((m) => m.id !== user?.id).length ?? 0;
  const isOneToOne = otherMembersCount === 1;
  const profileStats = useMemo(
    () => ({
      totalChats: chats.length,
      pinnedChats: pinnedChatIds.length,
      unreadCount: chats.reduce((total, chat) => total + (chat.unread_count ?? 0), 0)
    }),
    [chats, pinnedChatIds]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleResize = () => {
      setIsWideLayout(window.innerWidth >= 1200);
      setIsNarrow(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isWideLayout) {
      setViewMode("conversation");
    } else if (!currentChatId) {
      setViewMode("list");
    }
  }, [isWideLayout, currentChatId]);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoadingChats(true);
      try {
        const [chatsData, unreadCounts] = await Promise.all([getChats(), getUnreadCounts()]);
        const merged = chatsData.map((chat) => ({
          ...chat,
          unread_count: unreadCounts.per_chat[chat.id] ?? chat.unread_count
        }));
        setChats(merged);
        const chatFromUrl = urlChatId;
        const chatExists = chatFromUrl != null && merged.some((c) => c.id === chatFromUrl);
        const chatToOpen = chatExists ? chatFromUrl : null;
        if (chatToOpen) {
          subscribeToChat(chatToOpen);
          await fetchMessages(chatToOpen);
        } else if (chatFromUrl != null) {
          navigate("/", { replace: true });
        }
      } catch (err) {
        setError("Не удалось загрузить чаты");
      } finally {
        setLoadingChats(false);
      }
    };
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, urlChatId]);

  const fetchMessages = async (chatId: number, beforeId?: number | null) => {
    setLoadingMessages(true);
    try {
      const response = await getMessages(chatId, {
        limit: 50,
        before_id: beforeId ?? undefined
      });
      if (beforeId) {
        prependMessages(chatId, response.items, response.next_cursor ?? null);
      } else {
        setMessages(chatId, response.items, response.next_cursor ?? null);
      }
      if (!beforeId) {
        zeroUnread(chatId);
      }
      if (!isWideLayout) {
        setViewMode("conversation");
      }
    } catch {
      setError("Не удалось загрузить сообщения");
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSelectChat = async (chatId: number) => {
    navigate(`/chat/${chatId}`);
    setCurrentChat(chatId);
    subscribeToChat(chatId);
    if (!isWideLayout) {
      setViewMode("conversation");
    }
    if (!messagesByChat[chatId]) {
      await fetchMessages(chatId);
    } else {
      zeroUnread(chatId);
    }
  };

  useEffect(() => {
    if (!currentChatId || !user) return;
    const chatMessages = messagesByChat[currentChatId] ?? [];
    const unreadIds = chatMessages
      .filter((message) => message.sender_id !== user.id)
      .filter((message) => {
        const status = message.statuses.find((entry) => entry.user_id === user.id);
        return status?.status !== "read";
      })
      .map((message) => message.id);
    if (unreadIds.length > 0) {
      markRead(currentChatId, unreadIds);
      zeroUnread(currentChatId);
    }
  }, [messagesByChat, currentChatId, user?.id, markRead, zeroUnread]);

  const handleMessageScroll = useCallback(() => {
    const container = messageContainerRef.current;
    if (!container) return;
    setIsAtBottom(container.scrollTop >= -80);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = messageContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: 0, behavior });
    setIsAtBottom(true);
  }, []);

  useLayoutEffect(() => {
    const container = messageContainerRef.current;
    if (container) {
      container.scrollTop = 0;
    }
    setIsAtBottom(true);
  }, [currentChatId]);

  useEffect(() => {
    if (!searchTerm) {
      setSearchResults([]);
      return;
    }
    const handle = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await searchUsers(searchTerm);
        setSearchResults(results.filter((candidate) => candidate.id !== user?.id));
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 400);
    return () => window.clearTimeout(handle);
  }, [searchTerm, user?.id]);

  const handleCreateChat = async (target: UserPublic) => {
    try {
      const created = await createChat({ participantId: target.id });
      upsertChat(created);
      navigate(`/chat/${created.id}`);
      setCurrentChat(created.id);
      subscribeToChat(created.id);
      await fetchMessages(created.id);
      zeroUnread(created.id);
      setSearchTerm("");
      setSearchResults([]);
    } catch {
      setError("Не удалось создать чат");
    }
  };

  const handleSendMessage = (content: string) => {
    if (!currentChatId) return;
    sendMessage(currentChatId, content);
    if (!isWideLayout) {
      setViewMode("conversation");
    }
  };

  const handleSendVoice = async (blob: Blob, durationSec: number) => {
    if (!currentChatId || !user) return;
    try {
      const msg = await apiSendVoiceMessage(currentChatId, blob, durationSec);
      addMessage(currentChatId, msg, user.id);
      if (!isWideLayout) {
        setViewMode("conversation");
      }
    } catch {
      setError("Не удалось отправить голосовое сообщение");
    }
  };

  const handleSendFile = async (file: File) => {
    if (!currentChatId || !user) return;
    try {
      const msg = await apiSendFileMessage(currentChatId, file);
      addMessage(currentChatId, msg, user.id);
      if (!isWideLayout) {
        setViewMode("conversation");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Не удалось отправить файл";
      setError(`Файл: ${message}`);
    }
  };

  const VIDEO_NOTE_MAX_PER_MINUTE = 5;
  const videoNoteSentAtRef = useRef<number[]>([]);
  const [videoNoteRateLimitReached, setVideoNoteRateLimitReached] = useState(false);

  const updateVideoNoteRateLimit = useCallback(() => {
    const now = Date.now();
    const oneMinuteAgo = now - 60_000;
    videoNoteSentAtRef.current = videoNoteSentAtRef.current.filter((t) => t > oneMinuteAgo);
    setVideoNoteRateLimitReached(videoNoteSentAtRef.current.length >= VIDEO_NOTE_MAX_PER_MINUTE);
  }, []);

  useEffect(() => {
    const interval = setInterval(updateVideoNoteRateLimit, 5000);
    return () => clearInterval(interval);
  }, [updateVideoNoteRateLimit]);

  const handleSendVideoNote = async (blob: Blob, durationSec: number) => {
    if (!currentChatId || !user) return;
    if (videoNoteSentAtRef.current.length >= VIDEO_NOTE_MAX_PER_MINUTE) {
      setError("Лимит: не более 5 видеосообщений в минуту");
      return;
    }
    try {
      const msg = await apiSendVideoNoteMessage(currentChatId, blob, durationSec);
      videoNoteSentAtRef.current.push(Date.now());
      updateVideoNoteRateLimit();
      addMessage(currentChatId, msg, user.id);
      if (!isWideLayout) {
        setViewMode("conversation");
      }
    } catch {
      setError("Не удалось отправить видеосообщение");
    }
  };

  const handleLoadMore = async () => {
    if (!currentChatId) return;
    const cursor = cursors[currentChatId];
    if (cursor) {
      await fetchMessages(currentChatId, cursor);
    }
  };

  const handleProfileUpdate = async (payload: { username?: string; bio?: string | null }) => {
    const updated = await updateProfile(payload);
    if (user) {
      setUser({
        ...user,
        ...updated
      });
    }
    const currentChats = useChatStore.getState().chats;
    setChats(
      currentChats.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => (member.id === updated.id ? { ...member, ...updated } : member))
      }))
    );
    return updated;
  };

  const handleAvatarUpload = async (file: File) => {
    const updated = await uploadAvatar(file);
    if (user) {
      setUser({ ...user, ...updated });
    }
    const currentChats = useChatStore.getState().chats;
    setChats(
      currentChats.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => (member.id === updated.id ? { ...member, ...updated } : member))
      }))
    );
    return updated;
  };

  const memberName = (userId: number) => {
    if (userId === user?.id) return "Вы";
    return currentChat?.members.find((member) => member.id === userId)?.username ?? `user-${userId}`;
  };

  const memberAvatar = (userId: number) => {
    if (userId === user?.id) return user?.avatar_url ?? null;
    return currentChat?.members.find((member) => member.id === userId)?.avatar_url ?? null;
  };

  const htmlToPlainText = (html: string) => {
    if (typeof document === "undefined") return html.replace(/<[^>]*>/g, "");
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent ?? div.innerText ?? "";
  };

  const handleEditMessage = (message: { id: number; chat_id: number; content: string }) => {
    setEditingMessage({
      id: message.id,
      chat_id: message.chat_id,
      content: htmlToPlainText(message.content)
    });
  };

  const handleEditSubmit = async (messageId: number, chatId: number, content: string) => {
    try {
      const updated = await apiEditMessage(chatId, messageId, content);
      updateMessage(chatId, messageId, () => updated);
      setEditingMessage(null);
    } catch {
      setError("Не удалось отредактировать сообщение");
    }
  };

  const handleDeleteMessage = async (message: { id: number; chat_id: number }) => {
    if (!currentChatId || !user) return;
    if (!window.confirm("Удалить сообщение?")) return;
    removeMessage(message.chat_id, message.id);
    try {
      await apiDeleteMessage(message.chat_id, message.id);
    } catch {
      setError("Не удалось удалить сообщение");
      await fetchMessages(message.chat_id);
    }
  };

  const handleTogglePin = (chatId: number, shouldPin: boolean) => {
    if (shouldPin) {
      pinChat(chatId);
    } else {
      unpinChat(chatId);
    }
  };

  const handleCloseChat = () => {
    navigate("/");
    setViewMode("list");
    setCurrentChat(null);
  };

  const renderCloseButton = () => (
    <button
      type="button"
      onClick={handleCloseChat}
      title="Закрыть чат"
      style={{
        border: "1px solid var(--echo-glass-border)",
        background: "var(--echo-glass)",
        backdropFilter: "blur(8px)",
        color: "var(--echo-text-secondary)",
        width: 40,
        height: 40,
        borderRadius: "var(--echo-radius-sm)",
        cursor: "pointer",
        fontWeight: 600,
        fontSize: "1.2rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}
    >
      ←
    </button>
  );

  const renderPinButton = () =>
    currentChat ? (
      <button
        onClick={() => handleTogglePin(currentChat.id, !conversationPinned)}
        style={{
          border: "none",
          background: "var(--echo-accent-dim)",
          color: conversationPinned ? "#fbbf24" : "var(--echo-accent)",
          padding: "0.45rem 0.85rem",
          borderRadius: "999px",
          cursor: "pointer",
          fontWeight: 600
        }}
      >
        {conversationPinned ? "Открепить" : "Закрепить"}
      </button>
    ) : null;

  if (!user) {
    return null;
  }

  const errorBanner = error ? (
    <div
      style={{
        marginBottom: "1rem",
        padding: "0.85rem 1.15rem",
        borderRadius: "var(--echo-radius)",
        background: "var(--echo-error-dim)",
        border: "1px solid rgba(248, 113, 113, 0.15)",
        color: "#fecaca",
        backdropFilter: "blur(12px)",
        flexBasis: "100%"
      }}
    >
      {error}
    </div>
  ) : null;

  const showChatOverlay = Boolean(currentChatId) && !isWideLayout;

  const sideBySide = isWideLayout && Boolean(currentChatId);

  const chatListPanel = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: isNarrow ? "1rem" : "1.5rem",
        flex: sideBySide ? "1 1 0" : 1,
        width: sideBySide ? 380 : "100%",
        maxWidth: !sideBySide && isWideLayout ? 420 : undefined,
        minWidth: sideBySide ? 380 : undefined,
        alignSelf: !sideBySide && isWideLayout ? "flex-start" : undefined,
        minHeight: 0,
        overflowY: "auto",
        paddingRight: "0.25rem"
      }}
    >
      <ProfileCard
        user={user}
        onUpdate={handleProfileUpdate}
        onUploadAvatar={handleAvatarUpload}
        onLogout={logout}
        stats={profileStats}
      />
      <div
        style={{
        background: "var(--echo-glass-strong)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderRadius: isNarrow ? "var(--echo-radius)" : "var(--echo-radius-lg)",
        padding: isNarrow ? "1rem" : "1.25rem",
        border: "1px solid var(--echo-glass-border)",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        boxShadow: "var(--echo-shadow), var(--echo-glow)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontSize: "1.15rem" }}>Диалоги</h3>
          <span style={{
            fontSize: "0.78rem",
            color: connected ? "var(--echo-online)" : "var(--echo-error)",
            display: "flex", alignItems: "center", gap: "0.35rem"
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: "50%",
              background: connected ? "var(--echo-online)" : "var(--echo-error)",
              boxShadow: connected ? "0 0 8px var(--echo-online-glow)" : "none"
            }} />
            {connected ? "online" : "offline"}
          </span>
        </div>
        <input
          type="text"
          placeholder="Найти пользователя..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          style={{
            padding: "0.75rem 0.85rem",
            borderRadius: "var(--echo-radius)",
            border: "1px solid var(--echo-glass-border)",
            background: "var(--echo-glass)",
            backdropFilter: "blur(8px)",
            color: "var(--echo-text)",
            fontSize: "0.92rem",
            outline: "none",
            transition: "border-color var(--echo-transition), box-shadow var(--echo-transition)"
          }}
        />
        {searchLoading && <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Поиск...</span>}
        {searchResults.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {searchResults.map((candidate) => (
              <button
                key={candidate.id}
                onClick={() => handleCreateChat(candidate)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.55rem 0.75rem",
                  background: "var(--echo-accent-dim)",
                  borderRadius: "var(--echo-radius)",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left"
                }}
              >
                <Avatar src={candidate.avatar_url} name={candidate.username} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{candidate.username}</div>
                  {candidate.bio && (
                    <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{candidate.bio}</div>
                  )}
                </div>
                <span style={{ fontSize: "0.75rem", color: candidate.online ? "var(--echo-online)" : "var(--echo-text-muted)" }}>
                  {candidate.online ? "Онлайн" : "Оффлайн"}
                </span>
              </button>
            ))}
          </div>
        )}
        <div style={{ maxHeight: isWideLayout ? "420px" : "unset", overflowY: "auto", paddingRight: "0.5rem" }}>
          {loadingChats ? (
            <div style={{ color: "#94a3b8" }}>Загрузка чатов...</div>
          ) : (
            <ChatList
              chats={chats}
              pinnedChatIds={pinnedChatIds}
              currentUserId={user.id}
              selectedChatId={currentChatId}
              onSelect={handleSelectChat}
              onTogglePin={handleTogglePin}
            />
          )}
        </div>
      </div>
    </div>
  );

  const HEADER_H = isNarrow ? 60 : 72;
  const COMPOSER_H = isNarrow ? 70 : 80;

  const conversationContent = currentChat ? (
    <>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: HEADER_H,
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: isNarrow ? "0 0.75rem" : "0 1rem",
          borderBottom: "1px solid var(--echo-border)",
          gap: "1rem",
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(20px)",
          boxShadow: "var(--echo-shadow-sm)"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
          {renderCloseButton()}
          <Avatar
            src={currentCompanion?.avatar_url ?? null}
            name={currentCompanion?.username ?? "Чат"}
            size={40}
            online={currentChat.members.some((member) => member.id !== user.id && member.online)}
          />
          <div>
            <div style={{ fontSize: "1.05rem", fontWeight: 600 }}>
              {currentCompanion?.username ?? "Диалог"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
              {currentChat.members
                .filter((member) => member.id !== user.id)
                .map((member) =>
                  member.online ? "Онлайн" : `Был(а) ${member.last_seen ? formatDateTime(member.last_seen) : "давно"}`
                )
                .join(", ")}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          {isOneToOne && currentCompanion && (
            <>
              <button
                type="button"
                onClick={() => startCall(currentChat.id, currentCompanion.id, false)}
                title="Голосовой звонок"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "var(--echo-radius-sm)",
                  border: "1px solid rgba(52, 211, 153, 0.15)",
                  background: "rgba(52, 211, 153, 0.08)",
                  color: "var(--echo-online)",
                  cursor: "pointer",
                  fontSize: "1.1rem"
                }}
              >
                📞
              </button>
              <button
                type="button"
                onClick={() => startCall(currentChat.id, currentCompanion.id, true)}
                title="Видеозвонок"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "var(--echo-radius-sm)",
                  border: "1px solid var(--echo-glass-border)",
                  background: "var(--echo-accent-dim)",
                  color: "var(--echo-accent)",
                  cursor: "pointer",
                  fontSize: "1.1rem"
                }}
              >
                📹
              </button>
            </>
          )}
          {cursors[currentChat.id] && (
            <button
              type="button"
              onClick={handleLoadMore}
              style={{
                padding: "0.5rem 0.9rem",
                borderRadius: "var(--echo-radius-sm)",
                border: "1px solid var(--echo-glass-border)",
                background: "var(--echo-glass)",
                color: "var(--echo-accent)",
                cursor: "pointer",
                fontSize: "0.9rem"
              }}
            >
              История
            </button>
          )}
          {renderPinButton()}
        </div>
      </div>
      <div
        key={currentChatId}
        ref={messageContainerRef}
        onScroll={handleMessageScroll}
        style={{
          position: "absolute",
          top: HEADER_H,
          left: 0,
          right: 0,
          bottom: `calc(${COMPOSER_H}px + env(safe-area-inset-bottom, 0px))`,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column-reverse"
        }}
      >
        <div style={{
          padding: isNarrow ? "0.75rem" : "1rem",
          display: "flex",
          flexDirection: "column",
          gap: "1rem"
        }}>
          {loadingMessages ? null : currentMessages.length === 0 ? (
            <div style={{ color: "#94a3b8", textAlign: "center", marginTop: "2rem" }}>
              Здесь пока пусто. Напишите первое сообщение!
            </div>
          ) : (
            <MessageList
              messages={currentMessages}
              currentUserId={user.id}
              memberName={memberName}
              memberAvatar={memberAvatar}
              onEditMessage={handleEditMessage}
              onDeleteMessage={handleDeleteMessage}
            />
          )}
        </div>
      </div>
      {!isAtBottom && currentMessages.length > 0 && (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          title="К последнему сообщению"
          style={{
            position: "absolute",
            bottom: `calc(${COMPOSER_H}px + 12px + env(safe-area-inset-bottom, 0px))`,
            right: isNarrow ? "1rem" : "1.25rem",
            width: 40,
            height: 40,
            borderRadius: "50%",
            background: "var(--echo-glass-strong)",
            backdropFilter: "blur(12px)",
            border: "1px solid var(--echo-glass-border)",
            color: "var(--echo-accent)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "var(--echo-shadow), var(--echo-glow)",
            zIndex: 3
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
          </svg>
        </button>
      )}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          minHeight: COMPOSER_H,
          padding: isNarrow ? "0.4rem 0.75rem" : "0.5rem 1rem",
          paddingBottom: "calc(0.4rem + env(safe-area-inset-bottom, 0px))",
          borderTop: "1px solid var(--echo-border)",
          background: "var(--echo-glass-strong)",
          backdropFilter: "blur(20px)",
          display: "flex",
          alignItems: "center"
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: "flex", width: "100%" }}>
          <MessageComposer
            onSend={handleSendMessage}
            onSendVoice={handleSendVoice}
            onSendVideoNote={handleSendVideoNote}
            videoNoteRateLimitReached={videoNoteRateLimitReached}
            onSendFile={handleSendFile}
            disabled={!connected}
            editingMessage={editingMessage}
            onEditSubmit={handleEditSubmit}
            onCancelEdit={() => setEditingMessage(null)}
          />
        </div>
      </div>
    </>
  ) : null;

  const conversationPanelOverlay = (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "var(--echo-bg-deep)",
        zIndex: 10
      }}
    >
      <div style={{ position: "relative", width: "100%", height: "100%" }}>{conversationContent}</div>
    </div>
  );

  const conversationPanelInline = (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        position: "relative",
        background: "var(--echo-glass-strong)",
        backdropFilter: "blur(16px)",
        borderRadius: "var(--echo-radius-lg)",
        border: "1px solid var(--echo-glass-border)",
        overflow: "hidden",
        boxShadow: "var(--echo-shadow-lg), var(--echo-glow)"
      }}
    >
      {conversationContent}
    </div>
  );

  const callErrorBanner = callError ? (
    <div
      role="alert"
      style={{
        position: "fixed",
        top: "1rem",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 10000,
        padding: "0.75rem 1.25rem",
        borderRadius: "var(--echo-radius)",
        background: "var(--echo-error-dim)",
        backdropFilter: "blur(16px)",
        border: "1px solid rgba(248, 113, 113, 0.15)",
        color: "#fecaca",
        display: "flex",
        alignItems: "center",
        gap: "0.75rem",
        boxShadow: "var(--echo-shadow)"
      }}
    >
      <span>
        {callError === "user_offline"
          ? "Пользователь не в сети"
          : callError === "call_rate_limit_exceeded"
            ? "Слишком много вызовов. Подождите минуту."
            : callError}
      </span>
      <button
        type="button"
        onClick={clearError}
        style={{
          background: "transparent",
          border: "none",
          color: "#fecaca",
          cursor: "pointer",
          padding: "0.25rem",
          fontSize: "1.1rem"
        }}
      >
        ×
      </button>
    </div>
  ) : null;

  return (
    <div
      style={{
        height: "100dvh",
        overflow: "hidden",
        padding: isNarrow ? "0.5rem 0.75rem" : "1rem 1.5rem",
        display: "flex",
        flexDirection: "column",
        color: "#f8fafc",
        boxSizing: "border-box"
      }}
    >
      {callErrorBanner}
      <IncomingCallModal />
      <ActiveCallOverlay />
      {errorBanner}
      {sideBySide ? (
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            gap: "1.5rem",
            flex: 1,
            minHeight: 0,
            alignItems: "stretch"
          }}
        >
          {chatListPanel}
          {conversationPanelInline}
        </div>
      ) : (
        <>
          {chatListPanel}
          {showChatOverlay && conversationPanelOverlay}
        </>
      )}
    </div>
  );
};

export default DashboardPage;

