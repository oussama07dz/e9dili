'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import type { ChatAttachmentType, ChatRoomSummary } from '@/lib/types';

function getWsUrl(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (window.location.protocol === 'https:') {
      return `${window.location.origin}/chat`;
    }
    return `http://${window.location.hostname}:3000/chat`;
  }
  return 'http://localhost:3000/chat';
}

export interface ChatMessage {
  id: string;
  roomId?: string;
  senderId: string;
  senderRole?: 'CUSTOMER' | 'PRO' | 'ADMIN';
  sender?: {
    id: string;
    fullName?: string;
    avatarUrl?: string | null;
    role?: 'CUSTOMER' | 'PRO' | 'ADMIN';
  };
  content?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: ChatAttachmentType | string | null;
  isRead?: boolean;
  createdAt: string;
}

export interface OutgoingChatPayload {
  content?: string;
  attachmentUrl?: string;
  attachmentType?: ChatAttachmentType;
}

export interface SendMessageAck {
  ok: boolean;
  viaSocket: boolean;
  message?: ChatMessage;
  error?: string;
}

export function useChatSocket(
  roomId: string,
  token: string,
  currentUserId?: string,
  onRoomUpdated?: (room: ChatRoomSummary) => void,
  initialMessages?: ChatMessage[],
) {
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    Array.isArray(initialMessages) ? initialMessages : [],
  );
  const [isTyping, setIsTyping] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRoomUpdatedRef = useRef(onRoomUpdated);
  useEffect(() => {
    onRoomUpdatedRef.current = onRoomUpdated;
  }, [onRoomUpdated]);

  useEffect(() => {
    if (!roomId || !token) return;

    const socket = io(getWsUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const appendUnique = (msg: ChatMessage) => {
      setMessages((prev) => {
        if (msg.id && prev.some((m) => m.id === msg.id)) {
          return prev;
        }
        return [...prev, msg];
      });
    };

    socket.on('connect', () => {
      setIsConnected(true);
      setSocketError(null);
      socket.emit('join_room', { roomId }, (ack?: { error?: string }) => {
        if (ack?.error) {
          setSocketError(ack.error);
          return;
        }
        socket.emit('mark_as_read', { roomId });
      });
    });

    socket.on('connect_error', (err) => {
      setIsConnected(false);
      setSocketError(err.message || 'Socket connection error');
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('new_message', (msg: ChatMessage) => {
      if (msg.roomId && msg.roomId !== roomId) return;
      appendUnique(msg);
      if (currentUserId && msg.senderId !== currentUserId) {
        socket.emit('mark_as_read', { roomId });
      }
    });

    socket.on('messages_read', (data: { roomId: string; readerId: string }) => {
      if (data.roomId !== roomId) return;
      if (currentUserId && data.readerId !== currentUserId) {
        setMessages((prev) =>
          prev.map((m) => (m.senderId === currentUserId ? { ...m, isRead: true } : m)),
        );
      }
    });

    socket.on('room_updated', (room: ChatRoomSummary) => {
      if (room?.id === roomId) {
        onRoomUpdatedRef.current?.(room);
      }
    });

    socket.on('user_typing', (data: { roomId: string; userId: string; isTyping?: boolean }) => {
      if (data.roomId !== roomId) return;
      const typingNow = data.isTyping !== false;
      setIsTyping(typingNow);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (typingNow) {
        typingTimerRef.current = setTimeout(() => {
          setIsTyping(false);
        }, 3500);
      }
    });

    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      socket.emit('leave_room', { roomId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [roomId, token, currentUserId]);

  const sendMessage = useCallback(
    (payload: OutgoingChatPayload): Promise<SendMessageAck> => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        return Promise.resolve({ ok: false, viaSocket: false });
      }

      return new Promise((resolve) => {
        let settled = false;
        const timeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve({ ok: false, viaSocket: false });
          }
        }, 6000);

        socket.emit(
          'send_message',
          {
            roomId,
            content: payload.content,
            attachmentUrl: payload.attachmentUrl,
            attachmentType: payload.attachmentType,
          },
          (ack?: { success?: boolean; message?: ChatMessage; error?: string }) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            if (ack?.error) {
              resolve({ ok: false, viaSocket: true, error: ack.error });
              return;
            }
            if (ack?.message) {
              setMessages((prev) => {
                if (ack.message?.id && prev.some((m) => m.id === ack.message!.id)) {
                  return prev;
                }
                return [...prev, ack.message!];
              });
            }
            resolve({ ok: true, viaSocket: true, message: ack?.message });
          },
        );
      });
    },
    [roomId],
  );

  const sendTyping = useCallback(
    (isTypingState: boolean) => {
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('typing', {
          roomId,
          isTyping: isTypingState,
        });
      }
    },
    [roomId],
  );

  const emitMarkAsRead = useCallback(() => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('mark_as_read', { roomId });
    }
  }, [roomId]);

  return {
    isConnected,
    messages,
    setMessages,
    isTyping,
    socketError,
    sendMessage,
    sendTyping,
    emitMarkAsRead,
  };
}

/**
 * Lightweight user-channel listener for live inbox updates and unread count badges.
 */
export function useChatInboxEvents(
  token: string,
  onRoomUpdated: (room: ChatRoomSummary) => void,
) {
  const onRoomUpdatedRef = useRef(onRoomUpdated);
  useEffect(() => {
    onRoomUpdatedRef.current = onRoomUpdated;
  }, [onRoomUpdated]);

  useEffect(() => {
    if (!token) return;

    const socket = io(getWsUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('room_updated', (room: ChatRoomSummary) => {
      if (room?.id) {
        onRoomUpdatedRef.current(room);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);
}
