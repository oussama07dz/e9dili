import type { Request, Response } from 'express';

export const GUEST_CLAIM_COOKIE = 'eqdili_guest_claim';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  return cookieHeader.split(';').reduce<Record<string, string>>((acc, pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return acc;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        acc[key] = decodeURIComponent(val);
      } catch {
        acc[key] = val;
      }
    }
    return acc;
  }, {});
}

export function getGuestClaimCookie(req?: Pick<Request, 'headers'>): string | undefined {
  const cookieHeader = req?.headers?.cookie;
  const cookies = parseCookieHeader(typeof cookieHeader === 'string' ? cookieHeader : undefined);
  return cookies[GUEST_CLAIM_COOKIE];
}

export function setGuestClaimCookie(res: Response, token: string): void {
  res.cookie(GUEST_CLAIM_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: THIRTY_DAYS_MS,
  });
}

export function clearGuestClaimCookie(res: Response): void {
  res.clearCookie(GUEST_CLAIM_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}
