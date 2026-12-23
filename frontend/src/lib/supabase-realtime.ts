'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type RealtimeSignalType = 'message' | 'room_state' | 'read';

export interface RealtimeRefreshSignal {
  type?: RealtimeSignalType;
  ts?: number;
}

let cachedClient: SupabaseClient | null | undefined;

function getSupabasePublicConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseRealtimeConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

function getSupabaseRealtimeClient(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;

  const config = getSupabasePublicConfig();
  if (!config) {
    cachedClient = null;
    return null;
  }

  cachedClient = createClient(config.url, config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
  return cachedClient;
}

/**
 * Subscribes to a signal-only opaque HMAC Broadcast topic.
 * Never transmits or expects PII — receivers always fetch authorized data from NestJS.
 */
export function subscribeToRefreshTopic(
  topic: string,
  onSignal: (signal: RealtimeRefreshSignal) => void,
  onStatusChange?: (connected: boolean) => void,
): () => void {
  const client = getSupabaseRealtimeClient();
  if (!client || !topic) {
    onStatusChange?.(false);
    return () => {};
  }

  const channel = client
    .channel(topic, {
      config: {
        broadcast: { ack: false, self: false },
      },
    })
    .on('broadcast', { event: 'refresh' }, (msg) => {
      onSignal((msg?.payload || {}) as RealtimeRefreshSignal);
    })
    .subscribe((status) => {
      onStatusChange?.(status === 'SUBSCRIBED');
    });

  return () => {
    onStatusChange?.(false);
    void client.removeChannel(channel);
  };
}
