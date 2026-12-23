'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchChatRooms, fetchRealtimeTopics, clearAuthSession } from '@/lib/api';
import {
  isSupabaseRealtimeConfigured,
  subscribeToRefreshTopic,
} from '@/lib/supabase-realtime';
import { useChatInboxEvents } from '@/hooks/useSocket';
import { Language, translations } from '@/lib/translations';
import { AuthUser, ChatRoomSummary, getErrorStatus } from '@/lib/types';
import ProShell from '@/components/ProShell';
import MobileBottomNav from '@/components/MobileBottomNav';
import ChatInboxList from './ChatInboxList';
import ChatThreadView from './ChatThreadView';

interface ChatWorkspaceProps {
  lang: Language;
  activeRoomId?: string;
}

export default function ChatWorkspace({ lang, activeRoomId }: ChatWorkspaceProps) {
  const router = useRouter();
  const t = translations[lang] || translations.ar;

  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const handleUnauthorized = useCallback(() => {
    clearAuthSession();
    const target = activeRoomId ? `/${lang}/chat/${activeRoomId}` : `/${lang}/chat`;
    router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(target)}`);
  }, [lang, activeRoomId, router]);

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

  const isPro = currentUser?.role === 'PRO';
  const role: 'CUSTOMER' | 'PRO' = isPro ? 'PRO' : 'CUSTOMER';

  const workspaceBody = (
    <div
      className={`w-full bg-surface-container-lowest border border-border-subtle rounded-none md:rounded-2xl overflow-hidden flex ${
        isPro
          ? 'h-[calc(100vh-11rem)] md:h-[calc(100vh-7.5rem)] min-h-[520px]'
          : activeRoomId
          ? 'h-screen md:h-[calc(100vh-5.5rem)] max-w-[1360px] mx-auto md:my-2 min-h-[520px]'
          : 'h-[calc(100vh-8rem)] md:h-[calc(100vh-5.5rem)] max-w-[1360px] mx-auto md:my-2 min-h-[520px]'
      }`}
    >
      {/* Conversation List Pane: full width on mobile /chat, fixed sidebar on lg+ */}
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
  );

  if (isPro) {
    return (
      <ProShell lang={lang} activeNav="messages">
        {workspaceBody}
      </ProShell>
    );
  }

  return (
    <div className={`min-h-screen bg-surface ${activeRoomId ? 'pb-0' : 'pb-20 md:pb-6'}`}>
      <div className="md:px-4">{workspaceBody}</div>
      {!activeRoomId && <MobileBottomNav lang={lang} activeTab="messages" />}
    </div>
  );
}
