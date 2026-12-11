import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_FILE = /\.(.*)$/;
const SUPPORTED_LANGS = ['ar', 'fr', 'en'];

export function middleware(request: NextRequest) {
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
  const lang = SUPPORTED_LANGS.includes(maybeLang) ? maybeLang : 'fr';
  const subPath = segments.slice(1).join('/');

  const token = request.cookies.get('eqdili_token')?.value;
  const role = request.cookies.get('eqdili_role')?.value;

  // 1. PRO ROUTES: /pro, /pro/wallet, /pro/profile
  if (subPath === 'pro' || subPath.startsWith('pro/')) {
    if (!token) {
      const loginUrl = new URL(`/${lang}/auth/login`, request.url);
      loginUrl.searchParams.set('redirect', pathname);
      loginUrl.searchParams.set('role', 'pro');
      return NextResponse.redirect(loginUrl);
    }

    if (role !== 'PRO' && role !== 'ADMIN') {
      // Role is CUSTOMER: strictly forbid access to artisan leads & wallet
      const redirectUrl = new URL(`/${lang}/profile`, request.url);
      redirectUrl.searchParams.set('notice', 'pro_only');
      return NextResponse.redirect(redirectUrl);
    }
  }

  // 2. ADMIN ROUTES: /admin, /admin/*
  if (subPath === 'admin' || subPath.startsWith('admin/')) {
    if (!token || role !== 'ADMIN') {
      const loginUrl = new URL(`/${lang}/auth/login`, request.url);
      loginUrl.searchParams.set('redirect', pathname);
      loginUrl.searchParams.set('notice', 'admin_only');
      return NextResponse.redirect(loginUrl);
    }
  }

  // 3. AUTH ROUTES: /auth/login, /auth/register (excluding /auth/register/pro so customers can upgrade)
  if (subPath === 'auth/login' || subPath === 'auth/register') {
    if (token && role) {
      if (role === 'PRO') {
        return NextResponse.redirect(new URL(`/${lang}/pro`, request.url));
      }
      if (role === 'ADMIN') {
        return NextResponse.redirect(new URL(`/${lang}/admin`, request.url));
      }
      if (role === 'CUSTOMER') {
        return NextResponse.redirect(new URL(`/${lang}`, request.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/).*)'],
};
