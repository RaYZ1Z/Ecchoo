import { create } from "zustand";

import { ChatSummary, MessageDeliveryStatus, MessageWithStatus, UserPublic } from "../types/api";

const PINNED_STORAGE_KEY = "echoo.pinnedChats";

const readPinnedFromStorage = (): number[] => {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === "number") : [];
  } catch {
    return [];
  }
};

const writePinnedToStorage = (pinIds: number[]) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinIds));
  } catch {
    // ignore storage errors
  }
};

const orderChats = (chats: ChatSummary[], pinnedIds: number[]): ChatSummary[] => {
  if (!pinnedIds.length) return [...chats];
  const pinnedSet = new Set(pinnedIds);
  const remainingPinned = new Map<number, ChatSummary>();
  const others: ChatSummary[] = [];
  for (const chat of chats) {
    if (pinnedSet.has(chat.id)) {
      remainingPinned.set(chat.id, chat);
    } else {
      others.push(chat);
    }
  }
  const orderedPinned: ChatSummary[] = [];
  for (const id of pinnedIds) {
    const match = remainingPinned.get(id);
    if (match) {
      orderedPinned.push(match);
    }
  }
  // If there are chats flagged pinned that are new and not listed yet, append at top.
  return [...orderedPinned, ...others];
};

interface ChatState {
  chats: ChatSummary[];
  messages: Record<number, MessageWithStatus[]>;
  cursors: Record<number, number | null>;
  currentChatId: number | null;
  pinnedChatIds: number[];
  setChats: (chats: ChatSummary[]) => void;
  upsertChat: (chat: ChatSummary) => void;
  setCurrentChat: (chatId: number | null) => void;
  setMessages: (chatId: number, items: MessageWithStatus[], nextCursor: number | null) => void;
  prependMessages: (chatId: number, items: MessageWithStatus[], nextCursor: number | null) => void;
  addMessage: (chatId: number, message: MessageWithStatus, currentUserId: number) => void;
  updateMessage: (chatId: number, messageId: number, updater: (m: MessageWithStatus) => MessageWithStatus) => void;
  removeMessage: (chatId: number, messageId: number) => void;
  updateMessageStatus: (
    chatId: number,
    messageIds: number[],
    status: MessageDeliveryStatus,
    actorIds: number[]
  ) => void;
  zeroUnread: (chatId: number) => void;
  incrementUnread: (chatId: number) => void;
  updateMemberStatus: (userId: number, updater: Partial<UserPublic>) => void;
  pinChat: (chatId: number) => void;
  unpinChat: (chatId: number) => void;
  isPinned: (chatId: number) => boolean;
}

export const useChatStore = create<ChatState>((set, get) => {
  const initialPinned = readPinnedFromStorage();
  return {
  chats: [],
  messages: {},
  cursors: {},
  currentChatId: null,
  pinnedChatIds: initialPinned,
  setChats: (chats) =>
    set((state) => ({
      chats: orderChats(chats, state.pinnedChatIds)
    })),
  upsertChat: (chat) =>
    set((state) => {
      const index = state.chats.findIndex((c) => c.id === chat.id);
      let nextChats: ChatSummary[];
      if (index === -1) {
        nextChats = [chat, ...state.chats];
      } else {
        nextChats = [...state.chats];
        nextChats[index] = { ...nextChats[index], ...chat };
      }
      return { chats: orderChats(nextChats, state.pinnedChatIds) };
    }),
  setCurrentChat: (chatId) =>
    set((state) => {
      if (chatId === null) return { currentChatId: null };
      return { currentChatId: chatId };
    }),
  setMessages: (chatId, items, nextCursor) =>
    set((state) => ({
      messages: { ...state.messages, [chatId]: items },
      cursors: { ...state.cursors, [chatId]: nextCursor ?? null }
    })),
  prependMessages: (chatId, items, nextCursor) =>
    set((state) => {
      const existing = state.messages[chatId] ?? [];
      return {
        messages: { ...state.messages, [chatId]: [...items, ...existing] },
        cursors: { ...state.cursors, [chatId]: nextCursor ?? null }
      };
    }),
  addMessage: (chatId, message, currentUserId) =>
    set((state) => {
      const chatMessages = state.messages[chatId] ?? [];
      if (chatMessages.some((m) => m.id === message.id)) {
        return {};
      }
      const updatedMessages = [...chatMessages, message];
      const chats = state.chats.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              last_message: message,
              unread_count:
                state.currentChatId === chatId || message.sender_id === currentUserId
                  ? chat.unread_count
                  : chat.unread_count + 1
            }
          : chat
      );
      return {
        messages: { ...state.messages, [chatId]: updatedMessages },
        chats: orderChats(chats, state.pinnedChatIds)
      };
    }),
  updateMessage: (chatId, messageId, updater) =>
    set((state) => {
      const chatMessages = state.messages[chatId];
      if (!chatMessages) return {};
      const idx = chatMessages.findIndex((m) => m.id === messageId);
      if (idx === -1) return {};
      const updated = [...chatMessages];
      updated[idx] = updater(updated[idx]);
      const chats = state.chats.map((chat) =>
        chat.id === chatId && chat.last_message?.id === messageId
          ? { ...chat, last_message: updated[idx] }
          : chat
      );
      return {
        messages: { ...state.messages, [chatId]: updated },
        chats: orderChats(chats, state.pinnedChatIds)
      };
    }),
  removeMessage: (chatId, messageId) =>
    set((state) => {
      const chatMessages = state.messages[chatId];
      if (!chatMessages) return {};
      const filtered = chatMessages.filter((m) => m.id !== messageId);
      const chat = state.chats.find((c) => c.id === chatId);
      const wasLast = chat?.last_message?.id === messageId;
      const newLast = wasLast ? filtered[filtered.length - 1] ?? null : undefined;
      const chats = state.chats.map((c) =>
        c.id === chatId && newLast !== undefined
          ? { ...c, last_message: newLast }
          : c
      );
      return {
        messages: { ...state.messages, [chatId]: filtered },
        chats: orderChats(chats, state.pinnedChatIds)
      };
    }),
  updateMessageStatus: (chatId, messageIds, status, actorIds) =>
    set((state) => {
      const chatMessages = state.messages[chatId];
      if (!chatMessages) {
        return {};
      }
      const updatedMessages = chatMessages.map((message) => {
        if (!messageIds.includes(message.id)) {
          return message;
        }
        const statuses = message.statuses.map((entry) =>
          actorIds.includes(entry.user_id) ? { ...entry, status } : entry
        );
        return { ...message, statuses };
      });
      const chats = state.chats.map((chat) => {
        if (chat.id !== chatId) return chat;
        const unread = status === "read" ? 0 : chat.unread_count;
        return { ...chat, unread_count: unread };
      });
      return {
        messages: { ...state.messages, [chatId]: updatedMessages },
        chats: orderChats(chats, state.pinnedChatIds)
      };
    }),
  zeroUnread: (chatId) =>
    set((state) => ({
      chats: orderChats(
        state.chats.map((chat) =>
          chat.id === chatId ? { ...chat, unread_count: 0 } : chat
        ),
        state.pinnedChatIds
      )
    })),
  incrementUnread: (chatId) =>
    set((state) => ({
      chats: orderChats(
        state.chats.map((chat) =>
          chat.id === chatId ? { ...chat, unread_count: chat.unread_count + 1 } : chat
        ),
        state.pinnedChatIds
      )
    })),
  updateMemberStatus: (userId, updater) =>
    set((state) => ({
      chats: orderChats(
        state.chats.map((chat) => ({
          ...chat,
          members: chat.members.map((member) =>
            member.id === userId ? { ...member, ...updater } : member
          )
        })),
        state.pinnedChatIds
      )
    })),
  pinChat: (chatId) =>
    set((state) => {
      if (state.pinnedChatIds.includes(chatId)) {
        return {};
      }
      const nextPinned = [...state.pinnedChatIds, chatId];
      writePinnedToStorage(nextPinned);
      return {
        pinnedChatIds: nextPinned,
        chats: orderChats(state.chats, nextPinned)
      };
    }),
  unpinChat: (chatId) =>
    set((state) => {
      if (!state.pinnedChatIds.includes(chatId)) {
        return {};
      }
      const nextPinned = state.pinnedChatIds.filter((id) => id !== chatId);
      writePinnedToStorage(nextPinned);
      return {
        pinnedChatIds: nextPinned,
        chats: orderChats(state.chats, nextPinned)
      };
    }),
  isPinned: (chatId) => get().pinnedChatIds.includes(chatId)
};
});
