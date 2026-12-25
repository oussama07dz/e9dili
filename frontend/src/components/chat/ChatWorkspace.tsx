'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchChatRooms, fetchRealtimeTopics, clearAuthSession } from '@/lib/api';
import {
  isSupabaseRealtimeConfigured,
  subscribeToRefreshTopic,
} from '@/lib/supabase-realtime';
import { useChatInboxEvents, type ChatMessage } from '@/hooks/useSocket';
import { Language, translations } from '@/lib/translations';
import { AuthUser, ChatRoomSummary, getErrorStatus } from '@/lib/types';
import MobileBottomNav from '@/components/MobileBottomNav';
import ChatInboxList from './ChatInboxList';
import ChatThreadView from './ChatThreadView';

interface ChatWorkspaceProps {
  lang: Language;
  activeRoomId?: string;
}

/**
 * Unified, persistent chat workspace shared identically by CUSTOMER and PRO users.
 * Mounted inside `app/[lang]/chat/layout.tsx` so switching threads never reloads
 * the page, RoleGuard, Header, inbox list, or Realtime subscription.
 */
export default function ChatWorkspace({ lang, activeRoomId }: ChatWorkspaceProps) {
  const router = useRouter();
  const t = translations[lang] || translations.ar;

  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const activeRoomIdRef = useRef<string | undefined>(activeRoomId);
  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  // In-memory per-room message cache for instant (0ms) switching between conversations.
  const messageCacheRef = useRef<Map<string, ChatMessage[]>>(new Map());

  const handleUnauthorized = useCallback(() => {
    clearAuthSession();
    const room = activeRoomIdRef.current;
    const target = room ? `/${lang}/chat/${room}` : `/${lang}/chat`;
    router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(target)}`);
  }, [lang, router]);

  useEffect(() => {
    let cancelled = false;
    const savedToken = localStorage.getItem('eqdili_token') || '';
    const savedUserRaw = localStorage.getItem('eqdili_user');
    let parsedUser: AuthUser | null = null;
    if (savedUserRaw) {
      try {
        parsedUser = JSON.parse(savedUserRaw) as AuthUser;
      } catch {
        parsedUser = null;
      }
    }

    if (!savedToken) {
      queueMicrotask(() => {
        if (!cancelled) handleUnauthorized();
      });
      return;
    }

    queueMicrotask(() => {
      if (!cancelled) {
        setToken(savedToken);
        setCurrentUser(parsedUser);
      }
    });

    fetchChatRooms(savedToken)
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setRooms(data as ChatRoomSummary[]);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (getErrorStatus(err) === 401) {
          handleUnauthorized();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [handleUnauthorized]);

  const upsertRoom = useCallback((updated: ChatRoomSummary) => {
    setRooms((prev) => {
      const idx = prev.findIndex((r) => r.id === updated.id);
      const next =
        idx >= 0
          ? prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
          : [updated, ...prev];
      return next.sort((a, b) => {
        const timeA = a.lastMessage?.createdAt || a.createdAt || '';
        const timeB = b.lastMessage?.createdAt || b.createdAt || '';
        return new Date(timeB).getTime() - new Date(timeA).getTime();
      });
    });
  }, []);

  const handleMessagesUpdated = useCallback((roomId: string, nextMessages: ChatMessage[]) => {
    messageCacheRef.current.set(roomId, nextMessages);
  }, []);

  const getInitialRoomMeta = useCallback(
    (roomId: string): ChatRoomSummary | null => rooms.find((r) => r.id === roomId) || null,
    [rooms],
  );

  const initialRoomMeta = useMemo(
    () => (activeRoomId ? getInitialRoomMeta(activeRoomId) : null),
    [activeRoomId, getInitialRoomMeta],
  );

  const getCachedMessages = useCallback(
    (roomId: string): ChatMessage[] | undefined => messageCacheRef.current.get(roomId),
    [],
  );

  useChatInboxEvents(token, upsertRoom);

  // Signal-only Supabase Realtime subscription for live inbox updates on Vercel serverless.
  useEffect(() => {
    if (!token || !isSupabaseRealtimeConfigured()) return;
    let cancelled = false;
    let unsubscribe = () => {};
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshRooms = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchChatRooms(token)
          .then((data) => {
            if (!cancelled && Array.isArray(data)) {
              setRooms(data as ChatRoomSummary[]);
            }
          })
          .catch(() => {});
      }, 250);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshRooms();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    fetchRealtimeTopics(token)
      .then(({ enabled, userTopic }) => {
        if (cancelled || !enabled || !userTopic) return;
        unsubscribe = subscribeToRefreshTopic(userTopic, refreshRooms);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      unsubscribe();
    };
  }, [token]);

  const role: 'CUSTOMER' | 'PRO' = currentUser?.role === 'PRO' ? 'PRO' : 'CUSTOMER';

  return (
    <div className={`min-h-screen bg-surface ${activeRoomId ? 'pb-0' : 'pb-20 md:pb-4'}`}>
      <div className="max-w-[1440px] mx-auto md:px-4 md:py-3">
        <div
          className={`w-full bg-surface-container-lowest md:border md:border-border-subtle md:rounded-2xl md:shadow-sm overflow-hidden flex ${
            activeRoomId
              ? 'h-[100dvh] md:h-[calc(100dvh-5.5rem)] min-h-[520px]'
              : 'h-[calc(100dvh-8.25rem)] md:h-[calc(100dvh-5.5rem)] min-h-[520px]'
          }`}
        >
          {/* Conversation List Pane: full width on mobile /chat, persistent sidebar on lg+ */}
          <aside
            className={`${
              activeRoomId ? 'hidden lg:flex' : 'flex'
            } w-full lg:w-[360px] xl:w-[390px] shrink-0 border-e border-border-subtle flex-col min-h-0`}
          >
            <ChatInboxList
              lang={lang}
              role={role}
              rooms={rooms}
              activeRoomId={activeRoomId}
              loading={loading}
            />
          </aside>

          {/* Active Thread Pane */}
          <section
            className={`${
              activeRoomId ? 'flex' : 'hidden lg:flex'
            } flex-1 min-w-0 flex-col min-h-0`}
          >
            {activeRoomId && token ? (
              <ChatThreadView
                key={activeRoomId}
                lang={lang}
                roomId={activeRoomId}
                token={token}
                currentUser={currentUser}
                initialRoomMeta={initialRoomMeta}
                getCachedMessages={getCachedMessages}
                onMessagesUpdated={handleMessagesUpdated}
                onRoomUpdated={upsertRoom}
                onUnauthorized={handleUnauthorized}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-surface-warm/40 space-y-3">
                <div className="w-16 h-16 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[32px]">forum</span>
                </div>
                <h2 className="text-lg font-bold text-primary">{t.chatSelectPromptTitle}</h2>
                <p className="text-sm text-text-secondary max-w-sm leading-relaxed">
                  {t.chatSelectPromptSub}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
      {!activeRoomId && <MobileBottomNav lang={lang} activeTab="messages" />}
    </div>
  );
}
