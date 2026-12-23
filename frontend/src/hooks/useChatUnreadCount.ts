'use client';

import { useEffect, useState, useCallback } from 'react';
import { fetchChatUnreadCount, fetchRealtimeTopics } from '@/lib/api';
import {
  isSupabaseRealtimeConfigured,
  subscribeToRefreshTopic,
} from '@/lib/supabase-realtime';
import { useChatInboxEvents } from './useSocket';

export function useChatUnreadCount(enabled: boolean): number {
  const [token, setToken] = useState<string>('');
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const syncToken = useCallback(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem('eqdili_token') || '';
    setToken(saved);
  }, []);

  useEffect(() => {
    if (!enabled) {
      queueMicrotask(() => {
        setToken('');
        setUnreadCount(0);
      });
      return;
    }
    queueMicrotask(syncToken);
    window.addEventListener('auth-change', syncToken);
    window.addEventListener('storage', syncToken);
    return () => {
      window.removeEventListener('auth-change', syncToken);
      window.removeEventListener('storage', syncToken);
    };
  }, [enabled, syncToken]);

  const refreshCount = useCallback(() => {
    if (!enabled || !token) {
      queueMicrotask(() => setUnreadCount(0));
      return;
    }
    fetchChatUnreadCount(token)
      .then((count) => setUnreadCount(count))
      .catch(() => {});
  }, [enabled, token]);

  useEffect(() => {
    refreshCount();
    if (!enabled || !token) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshCount();
    };
    window.addEventListener('chat-unread-refresh', refreshCount);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('chat-unread-refresh', refreshCount);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, token, refreshCount]);

  useEffect(() => {
    if (!enabled || !token || !isSupabaseRealtimeConfigured()) return;
    let cancelled = false;
    let unsubscribe = () => {};
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const debouncedRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!cancelled) refreshCount();
      }, 250);
    };

    fetchRealtimeTopics(token)
      .then(({ enabled: rtEnabled, userTopic }) => {
        if (cancelled || !rtEnabled || !userTopic) return;
        unsubscribe = subscribeToRefreshTopic(userTopic, debouncedRefresh);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [enabled, token, refreshCount]);

  const handleRoomUpdated = useCallback(() => {
    refreshCount();
  }, [refreshCount]);

  useChatInboxEvents(enabled ? token : '', handleRoomUpdated);

  return unreadCount;
}
