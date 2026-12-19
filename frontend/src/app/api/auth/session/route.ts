import { NextRequest, NextResponse } from 'next/server';

const VALID_ROLES = new Set(['CUSTOMER', 'PRO', 'ADMIN']);
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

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

async function verifyJwtWithSecret(token: string, secret: string): Promise<{ role: string } | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(headerB64)));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(payloadB64)));
    if (header?.alg !== 'HS256') return null;
    if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) return null;
    if (typeof payload?.sub !== 'string' || !payload.sub.trim()) return null;
    if (typeof payload?.role !== 'string' || !VALID_ROLES.has(payload.role)) return null;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlToUint8Array(sigB64) as unknown as BufferSource,
      encoder.encode(`${headerB64}.${payloadB64}`) as unknown as BufferSource,
    );
    if (!valid) return null;
    return { role: payload.role };
  } catch {
    return null;
  }
}

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  return request.nextUrl.protocol === 'https:';
}

export async function POST(request: NextRequest) {
  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Token is required' }, { status: 400 });
  }

  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: 'JWT_SECRET is not configured on the frontend server' },
      { status: 500 },
    );
  }

  const verified = await verifyJwtWithSecret(token, secret);
  if (!verified) {
    return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
  }

  const isSecure = isHttpsRequest(request);
  const response = NextResponse.json({ ok: true, role: verified.role });
  response.cookies.set('eqdili_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
  response.cookies.set('eqdili_role', verified.role, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
  return response;
}

export async function DELETE(request: NextRequest) {
  const isSecure = isHttpsRequest(request);
  const response = NextResponse.json({ ok: true });
  response.cookies.set('eqdili_token', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 0,
  });
  response.cookies.set('eqdili_role', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 0,
  });
  return response;
}
