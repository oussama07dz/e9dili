'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

function getWsUrl(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:3000/chat`;
  }
  return 'http://localhost:3000/chat';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderRole?: 'CUSTOMER' | 'PRO' | 'ADMIN';
  sender?: {
    id: string;
    fullName?: string;
    avatarUrl?: string | null;
    role?: 'CUSTOMER' | 'PRO' | 'ADMIN';
  };
  content: string;
  attachmentUrl?: string | null;
  isRead?: boolean;
  createdAt: string;
}

export function useChatSocket(roomId: string, token: string) {
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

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
        }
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
      appendUnique(msg);
    });

    socket.on('message_received', (msg: ChatMessage) => {
      appendUnique(msg);
    });

    socket.on('user_typing', (data: { roomId: string; userId: string; isTyping?: boolean }) => {
      if (data.roomId === roomId) {
        setIsTyping(data.isTyping !== false);
      }
    });

    socket.on('user_stopped_typing', (data: { roomId: string; userId: string }) => {
      if (data.roomId === roomId) {
        setIsTyping(false);
      }
    });

    return () => {
      socket.emit('leave_room', { roomId });
      socket.disconnect();
    };
  }, [roomId, token]);

  const sendMessage = useCallback(
    (content: string, attachmentUrl?: string): boolean => {
      if (socketRef.current && isConnected) {
        socketRef.current.emit('send_message', {
          roomId,
          content,
          attachmentUrl,
        });
        return true;
      }
      return false;
    },
    [roomId, isConnected],
  );

  const sendTyping = useCallback(
    (isTypingState: boolean) => {
      if (socketRef.current && isConnected) {
        socketRef.current.emit('typing', {
          roomId,
          isTyping: isTypingState,
        });
      }
    },
    [roomId, isConnected],
  );

  return {
    isConnected,
    messages,
    setMessages,
    isTyping,
    socketError,
    sendMessage,
    sendTyping,
  };
}
