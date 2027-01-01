import {
  ApiErrorPayload,
  AuthUser,
  CreateServiceRequestPayload,
  RegisterUserPayload,
  ResendVerificationResponse,
  SubmitQuotePayload,
  UpdateProProfilePayload,
  VerifyEmailResponse,
  createApiError,
} from './types';

const inflightGetRequests = new Map<string, Promise<unknown>>();

function dedupeGet<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inflightGetRequests.get(key);
  if (existing) return existing as Promise<T>;
  const promise = fetcher().finally(() => {
    inflightGetRequests.delete(key);
  });
  inflightGetRequests.set(key, promise);
  return promise;
}

function buildApiError(errorData: ApiErrorPayload | null | undefined, status: number, fallback: string) {
  return createApiError(
    extractApiErrorMessage(errorData, fallback),
    status,
    errorData?.code,
    {
      remainingAttempts: errorData?.remainingAttempts,
      retryAfterSeconds: errorData?.retryAfterSeconds,
    },
  );
}

function extractApiErrorMessage(errorData: ApiErrorPayload | null | undefined, fallback: string): string {
  const msg = errorData?.message;
  if (Array.isArray(msg)) {
    const joined = msg.filter(Boolean).join(' • ');
    return joined || fallback;
  }
  if (typeof msg === 'string' && msg.trim()) {
    return msg;
  }
  return fallback;
}

function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (window.location.protocol === 'https:') {
      return `${window.location.origin}/api/v1`;
    }
    return `http://${window.location.hostname}:3000/api/v1`;
  }
  return 'http://localhost:3000/api/v1';
}

export function getFileUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  const base = getApiBase().replace(/\/api\/v1\/?$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

export async function uploadFile(
  file: File,
  type: 'image' | 'audio' | 'document' = 'image',
  token?: string,
): Promise<{ url: string; fullUrl: string; filename: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const authToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('eqdili_token') || undefined : undefined);
  const headers: Record<string, string> = {};
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${getApiBase()}/uploads/${type}`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'File upload failed'));
  }

  return await res.json();
}

export async function fetchWilayas(activeOnly = true) {
  return dedupeGet(`wilayas:${activeOnly}`, async () => {
    try {
      const res = await fetch(`${getApiBase()}/geo/wilayas?activeOnly=${activeOnly}`);
      if (!res.ok) throw new Error('Failed to fetch wilayas');
      return await res.json();
    } catch (err) {
      console.error('Error fetching wilayas:', err);
      return [];
    }
  });
}

export async function fetchCommunes(wilayaCode: number) {
  return dedupeGet(`communes:${wilayaCode}`, async () => {
    try {
      const res = await fetch(`${getApiBase()}/geo/wilayas/${wilayaCode}/communes?activeOnly=true`);
      if (!res.ok) throw new Error('Failed to fetch communes');
      return await res.json();
    } catch (err) {
      console.error('Error fetching communes:', err);
      return [];
    }
  });
}

export async function fetchCategories() {
  return dedupeGet('categories', async () => {
    try {
      const res = await fetch(`${getApiBase()}/categories`);
      if (!res.ok) throw new Error('Failed to fetch categories');
      return await res.json();
    } catch (err) {
      console.error('Error fetching categories:', err);
      return [];
    }
  });
}

export async function fetchServices() {
  return dedupeGet('services', async () => {
    try {
      const res = await fetch(`${getApiBase()}/services`);
      if (!res.ok) throw new Error('Failed to fetch services');
      return await res.json();
    } catch (err) {
      console.error('Error fetching services:', err);
      return [];
    }
  });
}

export async function fetchServiceIntake(slug: string) {
  try {
    const res = await fetch(`${getApiBase()}/services/${slug}/intake`);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error('Error fetching service intake:', err);
    return null;
  }
}

export async function createServiceRequest(data: CreateServiceRequestPayload, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${getApiBase()}/requests`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Failed to create request');
  }
  return await res.json();
}

export async function fetchRequestDetails(id: string, token?: string) {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${getApiBase()}/requests/${id}`, { headers });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to fetch request'), res.status);
  }
  return await res.json();
}

export async function fetchProLeads(token?: string) {
  try {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${getApiBase()}/pro/leads`, { headers });
    if (!res.ok) {
      return [];
    }
    return await res.json();
  } catch (err) {
    console.error('Error fetching pro leads:', err);
    return [];
  }
}

export async function submitQuote(quoteData: SubmitQuotePayload, token: string) {
  const res = await fetch(`${getApiBase()}/quotes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(quoteData),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Failed to submit quote');
  }
  return await res.json();
}

export async function acceptQuote(quoteId: string, token: string) {
  const res = await fetch(`${getApiBase()}/quotes/${quoteId}/accept`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to accept quote'), res.status);
  }
  return await res.json();
}

export async function declineQuote(quoteId: string, token: string) {
  const res = await fetch(`${getApiBase()}/quotes/${quoteId}/decline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to decline quote'), res.status);
  }
  return await res.json();
}

export async function fetchMyQuotes(token: string) {
  const res = await fetch(`${getApiBase()}/quotes/my`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to fetch submitted quotes'), res.status);
  }
  return await res.json();
}

export async function fetchBillingPacks() {
  try {
    const res = await fetch(`${getApiBase()}/billing/packs`);
    if (!res.ok) throw new Error('Failed to fetch billing packs');
    return await res.json();
  } catch (err) {
    console.error('Error fetching billing packs:', err);
    return [];
  }
}

export async function fetchWallet(token: string) {
  const res = await fetch(`${getApiBase()}/billing/wallet`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to fetch wallet'), res.status);
  }
  return await res.json();
}

export async function createChargilyCheckout(
  packId: string,
  token: string,
  paymentMethod: 'edahabia' | 'cib' = 'edahabia',
  lang = 'fr',
) {
  const res = await fetch(`${getApiBase()}/billing/recharge-pack`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ packId, paymentMethod, lang }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Chargily checkout creation failed'));
  }
  return await res.json();
}

export async function submitBaridiMobSlip(
  data: { packId: string; amountDzd: number; proofImageUrl: string; notes?: string },
  token: string,
) {
  const res = await fetch(`${getApiBase()}/billing/baridimob-slip`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Failed to submit slip'));
  }
  return await res.json();
}

export async function submitKyc(data: { ninNumber: string; idCardFrontUrl: string; idCardBackUrl: string; artisanCardUrl?: string }, token: string) {
  const res = await fetch(`${getApiBase()}/pro/kyc`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Failed to submit KYC documents'));
  }
  return await res.json();
}

export async function fetchKycStatus(token: string) {
  try {
    const res = await fetch(`${getApiBase()}/pro/kyc/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { id: null, kycStatus: 'UNSUBMITTED', isComplete: false };
    }
    return await res.json();
  } catch (err) {
    console.error('Error fetching KYC status:', err);
    return { id: null, kycStatus: 'UNSUBMITTED', isComplete: false };
  }
}

export async function fetchProProfile(token: string) {
  try {
    const res = await fetch(`${getApiBase()}/pro/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch (err) {
    console.error('Error fetching pro profile:', err);
    return null;
  }
}

export async function updateProProfile(data: UpdateProProfilePayload, token: string) {
  const res = await fetch(`${getApiBase()}/pro/profile`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to update profile');
  }
  return await res.json();
}

export async function submitReview(data: { requestId: string; rating: number; comment?: string }, token: string) {
  const res = await fetch(`${getApiBase()}/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to submit review');
  }
  return await res.json();
}

// --- ADMIN API ---
export async function fetchAdminStats(token: string) {
  const res = await fetch(`${getApiBase()}/admin/stats`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Unauthorized or failed to fetch stats');
  return await res.json();
}

export async function fetchAdminPendingKyc(token: string) {
  const res = await fetch(`${getApiBase()}/admin/kyc/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch pending KYC submissions');
  return await res.json();
}

export async function reviewKyc(proId: string, data: { status: 'APPROVED' | 'REJECTED'; rejectionReason?: string }, token: string) {
  const res = await fetch(`${getApiBase()}/admin/kyc/${proId}/review`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to review KYC');
  return await res.json();
}

export async function fetchAdminSlips(token: string) {
  const res = await fetch(`${getApiBase()}/admin/billing/slips`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch slips');
  return await res.json();
}

export async function reviewSlip(txId: string, data: { action: 'APPROVE' | 'REJECT'; notes?: string }, token: string) {
  const res = await fetch(`${getApiBase()}/admin/billing/slips/${txId}/review`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to review slip');
  return await res.json();
}

export async function fetchAdminWilayas(token: string) {
  const res = await fetch(`${getApiBase()}/admin/geo/wilayas`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch wilayas');
  return await res.json();
}

export async function toggleWilaya(code: number, token: string) {
  const res = await fetch(`${getApiBase()}/admin/geo/wilayas/${code}/toggle`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to toggle wilaya');
  return await res.json();
}

// --- CHAT API ---
export async function ensureChatRoom(
  data: { requestId: string; proId?: string },
  token: string,
) {
  const res = await fetch(`${getApiBase()}/chat/rooms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to open chat room'), res.status);
  }
  return await res.json();
}

export async function fetchChatRooms(token: string) {
  const res = await fetch(`${getApiBase()}/chat/rooms`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to fetch chat rooms'), res.status);
  }
  return await res.json();
}

export async function fetchChatRoomById(roomId: string, token: string) {
  const res = await fetch(`${getApiBase()}/chat/rooms/${roomId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to load chat room'), res.status);
  }
  return await res.json();
}

export async function fetchChatUnreadCount(token: string): Promise<number> {
  try {
    const res = await fetch(`${getApiBase()}/chat/unread-count`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 0;
    const data = (await res.json().catch(() => ({}))) as { unreadCount?: number };
    return Number(data?.unreadCount || 0);
  } catch {
    return 0;
  }
}

export async function markChatRoomRead(roomId: string, token: string) {
  const res = await fetch(`${getApiBase()}/chat/rooms/${roomId}/read`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return { updatedCount: 0 };
  return await res.json();
}

export async function fetchChatRoomMessages(
  roomId: string,
  token: string,
  limit = 50,
  after?: string,
) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (after) params.set('after', after);
  const res = await fetch(`${getApiBase()}/chat/rooms/${roomId}/messages?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to load chat messages'), res.status);
  }
  return await res.json();
}

export async function fetchRealtimeTopics(
  token: string,
): Promise<{ enabled: boolean; userTopic: string | null }> {
  try {
    const res = await fetch(`${getApiBase()}/chat/realtime-topics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return { enabled: false, userTopic: null };
    return (await res.json()) as { enabled: boolean; userTopic: string | null };
  } catch {
    return { enabled: false, userTopic: null };
  }
}

export async function sendChatMessageRest(
  roomId: string,
  payload: string | { content?: string; attachmentUrl?: string; attachmentType?: 'IMAGE' | 'VOICE_NOTE' },
  token: string,
) {
  const body = typeof payload === 'string' ? { content: payload } : payload;
  const res = await fetch(`${getApiBase()}/chat/rooms/${roomId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Failed to send message'), res.status);
  }
  return await res.json();
}

// --- AUTH SESSION & COOKIE MANAGEMENT ---
// Proxy reads the HttpOnly cookie set by /api/auth/session (never document.cookie from JS).
export async function setAuthSession(token: string, user: AuthUser | null | undefined, silent = false): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.setItem('eqdili_token', token);
    localStorage.setItem('eqdili_user', JSON.stringify(user));
    localStorage.removeItem('eqdili_guest_request');
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || 'Failed to establish secure session cookie');
    }
    if (!silent) {
      window.dispatchEvent(new Event('auth-change'));
    }
  }
}

export async function clearAuthSession(silent = false): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('eqdili_token');
    localStorage.removeItem('eqdili_user');
    await Promise.allSettled([
      fetch('/api/auth/session', { method: 'DELETE' }),
      fetch(`${getApiBase()}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      }),
    ]);
    if (!silent) {
      window.dispatchEvent(new Event('auth-change'));
    }
  }
}

function getRoleHomePath(lang: string, role?: string | null): string {
  if (role === 'PRO') return `/${lang}/pro`;
  if (role === 'ADMIN') return `/${lang}/admin`;
  return `/${lang}`;
}

export function resolveSafeRoleRedirect(
  lang: string,
  role?: string | null,
  explicitRedirect?: string | null,
): string {
  const defaultHome = getRoleHomePath(lang, role);
  if (!explicitRedirect || !explicitRedirect.startsWith('/') || explicitRedirect.startsWith('//')) {
    return defaultHome;
  }
  const [rawPath] = explicitRedirect.split('?');
  const segments = rawPath.split('/').filter(Boolean);
  const hasLangPrefix = segments.length > 0 && ['ar', 'fr', 'en'].includes(segments[0]);
  const subPath = hasLangPrefix ? segments.slice(1).join('/') : segments.join('/');

  if (subPath === 'admin' || subPath.startsWith('admin/')) {
    return role === 'ADMIN' ? explicitRedirect : defaultHome;
  }
  if (subPath === 'pro' || subPath.startsWith('pro/')) {
    return role === 'PRO' || role === 'ADMIN' ? explicitRedirect : defaultHome;
  }
  if (subPath === 'chat' || subPath.startsWith('chat/')) {
    return role === 'CUSTOMER' || role === 'PRO' ? explicitRedirect : defaultHome;
  }
  if (subPath === 'request/track' || subPath.startsWith('request/track/')) {
    return role === 'CUSTOMER' || role === 'ADMIN' ? explicitRedirect : defaultHome;
  }
  if (subPath === 'request' || subPath.startsWith('request/')) {
    return role === 'CUSTOMER' ? explicitRedirect : defaultHome;
  }
  if (subPath === 'auth/login' || subPath === 'auth/register') {
    return defaultHome;
  }
  return hasLangPrefix ? explicitRedirect : defaultHome;
}

// --- AUTH API ---
export async function loginUser(credentials: { emailOrPhone?: string; identifier?: string; password?: string }) {
  const payload = {
    identifier: credentials.identifier || credentials.emailOrPhone,
    password: credentials.password,
  };
  const res = await fetch(`${getApiBase()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw createApiError(extractApiErrorMessage(errorData, 'Login failed'), res.status);
  }
  return await res.json();
}

export async function registerUser(data: RegisterUserPayload) {
  const customerPayload: Omit<RegisterUserPayload, 'role'> & { role?: RegisterUserPayload['role'] } = {
    ...(data || {}),
  };
  delete customerPayload.role;
  const res = await fetch(`${getApiBase()}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(customerPayload),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Registration failed'));
  }
  return await res.json();
}

export async function registerProAtomic(data: {
  fullName: string;
  email?: string;
  phoneNumber: string;
  password: string;
  languagePref?: string;
  businessName: string;
  bio?: string;
  wilayaCode: number;
  communeId: number;
  serviceSlugs: string[];
  coverageRadiusKm?: number;
  coverageCommuneIds?: number[];
}) {
  const res = await fetch(`${getApiBase()}/auth/register/pro`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Pro registration failed'));
  }
  return await res.json();
}

export async function completeServiceRequest(requestId: string, token: string) {
  const res = await fetch(`${getApiBase()}/requests/${requestId}/complete`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Failed to mark request as completed'));
  }
  return await res.json();
}

export async function confirmSandboxCheckout(checkoutId: string, token: string) {
  const res = await fetch(`${getApiBase()}/billing/sandbox/confirm/${encodeURIComponent(checkoutId)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Failed to confirm sandbox checkout'));
  }
  return await res.json();
}

export async function loginWithGoogle(idToken: string, role?: string) {
  const res = await fetch(`${getApiBase()}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ idToken, role }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(errorData, 'Google sign-in failed'));
  }
  return await res.json();
}

export async function requestPasswordReset(email: string) {
  const res = await fetch(`${getApiBase()}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Password reset request failed');
  }
  return await res.json();
}

export async function resetPassword(token: string, newPassword: string) {
  const res = await fetch(`${getApiBase()}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Password reset failed');
  }
  return await res.json();
}

export async function resetPasswordWithOtp(email: string, code: string, newPassword: string) {
  const res = await fetch(`${getApiBase()}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code, newPassword }),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Password reset failed');
  }
  return await res.json();
}

export async function verifyEmailOtp(
  code: string,
  email?: string,
  token?: string,
): Promise<VerifyEmailResponse> {
  const authToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('eqdili_token') || undefined : undefined);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const body: { code: string; email?: string } = { code };
  if (email && email.trim()) {
    body.email = email.trim();
  }
  const res = await fetch(`${getApiBase()}/auth/verify-email`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Email verification failed');
  }
  return (await res.json()) as VerifyEmailResponse;
}

export async function resendVerificationOtp(
  email?: string,
  token?: string,
): Promise<ResendVerificationResponse> {
  const authToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('eqdili_token') || undefined : undefined);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const body: { email?: string } = {};
  if (email && email.trim()) {
    body.email = email.trim();
  }
  const res = await fetch(`${getApiBase()}/auth/resend-verification`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
    throw buildApiError(errorData, res.status, 'Failed to resend verification code');
  }
  return (await res.json()) as ResendVerificationResponse;
}

export async function fetchCurrentUser(token: string) {
  return dedupeGet(`auth:me:${token.slice(-16)}`, async () => {
    const res = await fetch(`${getApiBase()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errorData = (await res.json().catch(() => ({}))) as ApiErrorPayload;
      throw createApiError(extractApiErrorMessage(errorData, 'Failed to fetch user profile'), res.status);
    }
    return await res.json();
  });
}

export async function updateUserProfile(data: { fullName?: string; phoneNumber?: string; languagePref?: string; avatarUrl?: string }, token: string) {
  const res = await fetch(`${getApiBase()}/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to update profile');
  }
  return await res.json();
}

export async function changePassword(data: { currentPassword: string; newPassword: string }, token: string) {
  const res = await fetch(`${getApiBase()}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to change password');
  }
  return await res.json();
}

export async function fetchCustomerRequests(token: string) {
  const res = await fetch(`${getApiBase()}/requests/my/history`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || 'Failed to fetch requests');
  }
  return await res.json();
}

