'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { fetchChatRooms, fetchRealtimeTopics, clearAuthSession } from '@/lib/api';
import {
  isSupabaseRealtimeConfigured,
  subscribeToRefreshTopic,
} from '@/lib/supabase-realtime';
import { useChatInboxEvents, type ChatMessage } from '@/hooks/useSocket';
import { Language, translations } from '@/lib/translations';
import { AuthUser, ChatRoomSummary, getErrorStatus } from '@/lib/types';
import { EqdiliMark } from '@/components/EqdiliMark';
import MobileBottomNav from '@/components/MobileBottomNav';
import ChatInboxList from './ChatInboxList';
import ChatThreadView from './ChatThreadView';

interface ChatWorkspaceProps {
  lang: Language;
  activeRoomId?: string;
}

export default function ChatWorkspace({ lang, activeRoomId: propRoomId }: ChatWorkspaceProps) {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const t = translations[lang] || translations.ar;

  const rawParamRoomId = params?.roomId;
  const paramRoomId = Array.isArray(rawParamRoomId) ? rawParamRoomId[0] : rawParamRoomId;
  const activeRoomId = propRoomId || (typeof paramRoomId === 'string' && paramRoomId ? paramRoomId : undefined);

  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);

  // In-memory cache of messages per room so switching back and forth is instant (0ms).
  const [messagesCache, setMessagesCache] = useState<Record<string, ChatMessage[]>>({});

  const handleUnauthorized = useCallback(() => {
    clearAuthSession();
    const target = activeRoomId ? `/${lang}/chat/${activeRoomId}` : `/${lang}/chat`;
    router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(target)}`);
  }, [lang, activeRoomId, router]);

  // Load auth + initial rooms list ONCE on entering /chat (never re-runs on room switch).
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
        if (!cancelled) {
          clearAuthSession();
          router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(pathname || `/${lang}/chat`)}`);
        }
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
          clearAuthSession();
          router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(pathname || `/${lang}/chat`)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, router]);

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

  const handleMessagesChange = useCallback((roomId: string, nextMessages: ChatMessage[]) => {
    setMessagesCache((prev) =>
      prev[roomId] === nextMessages ? prev : { ...prev, [roomId]: nextMessages },
    );
  }, []);

  useChatInboxEvents(token, upsertRoom);

  // Persistent signal-only Supabase Realtime subscription for live inbox updates.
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
  const portalHref = isPro ? `/${lang}/pro` : `/${lang}`;
  const portalLabel = isPro ? t.chantiers : t.myRequests;

  const totalUnread = useMemo(
    () => rooms.reduce((sum, r) => sum + (r.unreadCount || 0), 0),
    [rooms],
  );

  const activeInitialMeta = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) || null : null),
    [activeRoomId, rooms],
  );

  const activeInitialMessages = activeRoomId ? messagesCache[activeRoomId] : undefined;

  const switchLanguage = (nextLang: Language) => {
    if (nextLang === lang) return;
    const segs = (pathname || '').split('/').filter(Boolean);
    if (['ar', 'fr', 'en'].includes(segs[0])) {
      segs[0] = nextLang;
    } else {
      segs.unshift(nextLang);
    }
    router.push('/' + segs.join('/'));
  };

  return (
    <div className="h-dvh flex flex-col bg-surface text-on-surface overflow-hidden">
      {/* Unified Compact Top Bar — IDENTICAL for Customer & Artisan */}
      <header className="shrink-0 z-30 bg-surface-container-lowest border-b border-border-subtle">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href={portalHref}
              className="flex items-center gap-2 rounded-lg px-1 py-1 shrink-0 hover:opacity-90 transition-opacity"
            >
              <EqdiliMark className="w-8 h-8 shrink-0" />
              <span className="text-base sm:text-lg font-bold tracking-tight text-primary hidden sm:inline">
                {t.brand}
              </span>
            </Link>

            <span className="h-5 w-px bg-border-subtle hidden sm:inline-block" />

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm sm:text-base font-bold text-primary truncate">
                {t.messagesNav}
              </span>
              {totalUnread > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center shrink-0">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={portalHref}
              className="min-h-[36px] px-3 rounded-lg border border-border-subtle bg-surface-subtle hover:bg-surface-container-high text-xs font-semibold text-primary flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isPro ? 'work' : 'assignment'}
              </span>
              <span className="hidden sm:inline">{portalLabel}</span>
            </Link>

            <div className="flex items-center border border-border-subtle rounded-lg p-0.5 bg-surface-subtle text-[11px]">
              {(['ar', 'fr', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLanguage(code)}
                  className={`px-2 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                    lang === code
                      ? 'bg-surface-canvas text-primary shadow-xs'
                      : 'text-text-secondary hover:text-primary'
                  }`}
                >
                  {code === 'ar' ? 'ع' : code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Unified Split-Pane Workspace — IDENTICAL dimensions for Customer & Artisan */}
      <div
        className={`flex-1 min-h-0 w-full max-w-[1440px] mx-auto md:px-4 md:py-3 flex flex-col ${
          activeRoomId ? 'pb-0' : 'pb-16 md:pb-3'
        }`}
      >
        <div className="flex-1 min-h-0 w-full bg-surface-container-lowest border-y md:border border-border-subtle md:rounded-2xl overflow-hidden flex">
          {/* Conversation List Pane: full width on mobile /chat, fixed sidebar on lg+ */}
          <aside
            className={`${
              activeRoomId ? 'hidden lg:flex' : 'flex'
            } w-full lg:w-[360px] xl:w-[380px] shrink-0 border-e border-border-subtle flex-col min-h-0`}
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
                initialRoomMeta={activeInitialMeta}
                initialMessages={activeInitialMessages}
                onMessagesChange={handleMessagesChange}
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

      {/* Same mobile bottom nav ONLY on /chat inbox list (hidden in thread view for full height) */}
      {!activeRoomId && <MobileBottomNav lang={lang} activeTab="messages" />}
    </div>
  );
}
