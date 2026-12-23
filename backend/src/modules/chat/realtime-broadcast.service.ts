import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { getUploadSigningSecret } from '../../common/utils/env.util';

export type RealtimeSignalType = 'message' | 'room_state' | 'read';

function buildSupabaseHeaders(serviceKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
  };
  // Modern sb_secret_* keys are non-JWT keys and must use apikey only.
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

/**
 * Signal-only Supabase Realtime Broadcast dispatcher.
 *
 * Security invariants:
 * 1. Never sends PII, message text, phone numbers, names, or attachments — only `{ type, ts }`.
 * 2. Uses opaque HMAC-SHA256 topic names so unauthorized clients cannot guess room/user topics.
 * 3. Uses short timeout and fails non-fatally so Realtime hiccups never break writes.
 */
@Injectable()
export class RealtimeBroadcastService {
  private readonly logger = new Logger(RealtimeBroadcastService.name);

  isEnabled(): boolean {
    return Boolean(
      process.env.SUPABASE_URL?.trim() &&
        process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    );
  }

  getRoomTopic(roomId: string): string {
    const digest = crypto
      .createHmac('sha256', getUploadSigningSecret())
      .update(`rt-room:${roomId}`)
      .digest('hex')
      .slice(0, 32);
    return `eqdili-r-${digest}`;
  }

  getUserTopic(userId: string): string {
    const digest = crypto
      .createHmac('sha256', getUploadSigningSecret())
      .update(`rt-user:${userId}`)
      .digest('hex')
      .slice(0, 32);
    return `eqdili-u-${digest}`;
  }

  async broadcastSignals(topics: string[], type: RealtimeSignalType): Promise<void> {
    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceKey) return;

    const uniqueTopics = Array.from(new Set(topics.filter(Boolean)));
    if (uniqueTopics.length === 0) return;

    const endpoint = `${supabaseUrl}/realtime/v1/api/broadcast`;
    const body = JSON.stringify({
      messages: uniqueTopics.map((topic) => ({
        topic,
        event: 'refresh',
        payload: { type, ts: Date.now() },
        private: false,
      })),
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildSupabaseHeaders(serviceKey),
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(
          `Supabase Realtime broadcast returned ${res.status}: ${text.slice(0, 160)}`,
        );
      }
    } catch (err: any) {
      this.logger.warn(`Supabase Realtime broadcast failed: ${err?.message || 'unknown error'}`);
    } finally {
      clearTimeout(timeout);
    }
  }
}
