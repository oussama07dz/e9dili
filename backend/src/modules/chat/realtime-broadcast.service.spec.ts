import { RealtimeBroadcastService } from './realtime-broadcast.service';

describe('RealtimeBroadcastService Unit Tests', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => '' }) as any;
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('produces deterministic opaque HMAC topics that do not contain raw IDs', () => {
    const svc = new RealtimeBroadcastService();
    const t1 = svc.getRoomTopic('11111111-1111-1111-1111-111111111111');
    const t2 = svc.getRoomTopic('11111111-1111-1111-1111-111111111111');
    const u1 = svc.getUserTopic('22222222-2222-2222-2222-222222222222');

    expect(t1).toBe(t2);
    expect(t1.startsWith('eqdili-r-')).toBe(true);
    expect(t1).not.toContain('11111111');
    expect(u1.startsWith('eqdili-u-')).toBe(true);
    expect(u1).not.toContain('22222222');
  });

  it('uses apikey-only header for sb_secret_* keys and sends signal-only payloads', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
    const svc = new RealtimeBroadcastService();

    await svc.broadcastSignals(['eqdili-r-abc', 'eqdili-r-abc'], 'message');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://example.supabase.co/realtime/v1/api/broadcast');
    expect(init.headers.apikey).toBe('sb_secret_test_key');
    expect(init.headers.Authorization).toBeUndefined();

    const parsed = JSON.parse(init.body);
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.messages[0].event).toBe('refresh');
    expect(Object.keys(parsed.messages[0].payload).sort()).toEqual(['ts', 'type']);
    expect(parsed.messages[0].payload.type).toBe('message');
  });

  it('sends Authorization Bearer header for legacy JWT service_role keys', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiJ9.legacy';
    const svc = new RealtimeBroadcastService();

    await svc.broadcastSignals(['eqdili-u-xyz'], 'room_state');

    const [, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(init.headers.apikey).toBe('eyJhbGciOiJIUzI1NiJ9.legacy');
    expect(init.headers.Authorization).toBe('Bearer eyJhbGciOiJIUzI1NiJ9.legacy');
  });

  it('no-ops cleanly when Supabase env vars are missing', async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const svc = new RealtimeBroadcastService();

    expect(svc.isEnabled()).toBe(false);
    await svc.broadcastSignals(['eqdili-r-abc'], 'read');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
