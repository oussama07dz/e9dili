import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_FILE = /\.(.*)$/;
const SUPPORTED_LANGS = ['ar', 'fr', 'en'];
const VALID_ROLES = new Set(['CUSTOMER', 'PRO', 'ADMIN']);

type UserRole = 'CUSTOMER' | 'PRO' | 'ADMIN';

interface VerifiedSession {
  sub: string;
  role: UserRole;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtSegment<T = Record<string, unknown>>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function verifyHs256Signature(
  signingInput: string,
  signatureB64Url: string,
  secret: string,
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signature = base64UrlToUint8Array(signatureB64Url);
    const data = encoder.encode(signingInput);
    return await crypto.subtle.verify(
      'HMAC',
      key,
      signature as unknown as BufferSource,
      data as unknown as BufferSource,
    );
  } catch {
    return false;
  }
}

async function parseAndVerifyToken(token: string | undefined): Promise<VerifiedSession | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    return null;
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtSegment<{ alg?: string }>(headerB64);
  const payload = decodeJwtSegment<{ sub?: string; role?: string; exp?: number }>(payloadB64);

  if (!header || !payload) return null;
  if (header.alg && header.alg !== 'HS256') return null;

  // Enforce expiration if exp claim is present
  if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
    return null;
  }

  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    return null;
  }

  if (typeof payload.role !== 'string' || !VALID_ROLES.has(payload.role)) {
    return null;
  }

  // Fail closed: never accept unverified JWTs when JWT_SECRET is absent.
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    return null;
  }
  const validSig = await verifyHs256Signature(`${headerB64}.${payloadB64}`, signatureB64, secret);
  if (!validSig) {
    return null;
  }

  return {
    sub: payload.sub,
    role: payload.role as UserRole,
  };
}

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  return request.nextUrl.protocol === 'https:';
}

function clearAuthCookies(res: NextResponse, request: NextRequest): NextResponse {
  const isSecure = isHttpsRequest(request);
  res.cookies.set('eqdili_token', '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: isSecure });
  res.cookies.set('eqdili_role', '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: isSecure });
  return res;
}

function redirectToLogin(
  request: NextRequest,
  lang: string,
  pathname: string,
  extraParams?: Record<string, string>,
  hadInvalidToken = false,
): NextResponse {
  const loginUrl = new URL(`/${lang}/auth/login`, request.url);
  loginUrl.searchParams.set('redirect', pathname);
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      loginUrl.searchParams.set(key, value);
    }
  }
  const response = NextResponse.redirect(loginUrl);
  return hadInvalidToken ? clearAuthCookies(response, request) : response;
}

function redirectRoleMismatch(request: NextRequest, lang: string, role: UserRole, notice = 'unauthorized'): NextResponse {
  const target =
    role === 'PRO'
      ? `/${lang}/pro?notice=${notice}`
      : role === 'ADMIN'
      ? `/${lang}/admin?notice=${notice}`
      : `/${lang}?notice=${notice}`;
  return NextResponse.redirect(new URL(target, request.url));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Ignore static assets, internal next paths, and api routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/icons') ||
    pathname === '/manifest.json' ||
    pathname === '/sw.js' ||
    pathname === '/favicon.ico' ||
    PUBLIC_FILE.test(pathname)
  ) {
    return NextResponse.next();
  }

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return NextResponse.next();
  }

  const maybeLang = segments[0];
  if (!SUPPORTED_LANGS.includes(maybeLang)) {
    return NextResponse.next();
  }
  const lang = maybeLang;
  const subPath = segments.slice(1).join('/');

  const rawToken = request.cookies.get('eqdili_token')?.value;
  const auth = await parseAndVerifyToken(rawToken);
  const hadInvalidToken = Boolean(rawToken && !auth);

  // 1. PRO ROUTES: /pro, /pro/wallet, /pro/profile (Credentials + PRO or ADMIN role)
  if (subPath === 'pro' || subPath.startsWith('pro/')) {
    if (!auth) {
      return redirectToLogin(request, lang, pathname, { role: 'pro' }, hadInvalidToken);
    }
    if (auth.role !== 'PRO' && auth.role !== 'ADMIN') {
      return NextResponse.redirect(new URL(`/${lang}/profile?notice=pro_only`, request.url));
    }
  }

  // 2. ADMIN ROUTES: /admin, /admin/* (Credentials + ADMIN role ONLY)
  if (subPath === 'admin' || subPath.startsWith('admin/')) {
    if (!auth) {
      return redirectToLogin(request, lang, pathname, { notice: 'admin_only' }, hadInvalidToken);
    }
    if (auth.role !== 'ADMIN') {
      return redirectRoleMismatch(request, lang, auth.role, 'unauthorized');
    }
  }

  // 3. PROFILE ROUTES: /profile, /profile/* (Credentials required; any valid role)
  if (subPath === 'profile' || subPath.startsWith('profile/')) {
    if (!auth) {
      return redirectToLogin(request, lang, pathname, { notice: 'auth_required' }, hadInvalidToken);
    }
  }

  // 4. CHAT ROUTES: /chat, /chat/* (Credentials + CUSTOMER or PRO role)
  if (subPath === 'chat' || subPath.startsWith('chat/')) {
    if (!auth) {
      return redirectToLogin(request, lang, pathname, { notice: 'auth_required' }, hadInvalidToken);
    }
    if (auth.role !== 'CUSTOMER' && auth.role !== 'PRO') {
      return redirectRoleMismatch(request, lang, auth.role, 'unauthorized');
    }
  }

  // 5. REQUEST TRACKING ROUTES: /request/track/* (Credentials + CUSTOMER or ADMIN role)
  if (subPath === 'request/track' || subPath.startsWith('request/track/')) {
    if (!auth) {
      return redirectToLogin(request, lang, pathname, { notice: 'auth_required' }, hadInvalidToken);
    }
    if (auth.role !== 'CUSTOMER' && auth.role !== 'ADMIN') {
      return redirectRoleMismatch(request, lang, auth.role, 'unauthorized');
    }
  }

  // 6. REQUEST INTAKE ROUTES: /request/[slug] (Guests & CUSTOMER only; block PRO / ADMIN)
  if (
    (subPath === 'request' || subPath.startsWith('request/')) &&
    subPath !== 'request/track' &&
    !subPath.startsWith('request/track/')
  ) {
    if (auth && auth.role !== 'CUSTOMER') {
      return redirectRoleMismatch(request, lang, auth.role, 'customer_only');
    }
  }

  // 7. AUTH ROUTES: /auth/login, /auth/register (Redirect authenticated users to role portal)
  if (subPath === 'auth/login' || subPath === 'auth/register') {
    if (auth) {
      if (auth.role === 'PRO') {
        return NextResponse.redirect(new URL(`/${lang}/pro`, request.url));
      }
      if (auth.role === 'ADMIN') {
        return NextResponse.redirect(new URL(`/${lang}/admin`, request.url));
      }
      return NextResponse.redirect(new URL(`/${lang}`, request.url));
    }
  }

  // 8. PRO REGISTRATION / UPGRADE: /auth/register/pro (Guests & CUSTOMER only; block ADMIN)
  if (subPath === 'auth/register/pro') {
    if (auth && auth.role === 'ADMIN') {
      return redirectRoleMismatch(request, lang, auth.role, 'unauthorized');
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-eqdili-lang', lang);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  return hadInvalidToken ? clearAuthCookies(response, request) : response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/).*)'],
};
