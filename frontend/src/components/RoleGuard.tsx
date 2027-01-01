'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useParams, usePathname } from 'next/navigation';
import { resolveLanguage } from '@/lib/translations';
import { fetchCurrentUser, setAuthSession, clearAuthSession } from '@/lib/api';

export type UserRole = 'PRO' | 'CUSTOMER' | 'ADMIN';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  allowGuest?: boolean;
  fallbackUrl?: string;
  children: React.ReactNode;
}

export default function RoleGuard({
  allowedRoles,
  allowGuest = false,
  fallbackUrl,
  children,
}: RoleGuardProps) {
  const router = useRouter();
  const params = useParams();
  const pathname = usePathname();
  const rawLang = params?.lang as string;
  const lang = resolveLanguage(rawLang);
  const allowedRolesKey = allowedRoles.join(',');

  const [authorized, setAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    const allowedList = allowedRolesKey.split(',').filter(Boolean) as UserRole[];

    const redirectUnauthorizedRole = (userRole: UserRole) => {
      if (userRole === 'CUSTOMER' && allowedList.includes('PRO')) {
        router.replace(`/${lang}/profile?notice=pro_only`);
      } else if (userRole === 'PRO') {
        router.replace(`/${lang}/pro?notice=${allowGuest ? 'customer_only' : 'unauthorized'}`);
      } else if (userRole === 'ADMIN') {
        router.replace(`/${lang}/admin?notice=${allowGuest ? 'customer_only' : 'unauthorized'}`);
      } else {
        router.replace(fallbackUrl || `/${lang}?notice=unauthorized`);
      }
    };

    const verifyAccess = async () => {
      const token = localStorage.getItem('eqdili_token');

      if (!token) {
        if (localStorage.getItem('eqdili_user')) {
          clearAuthSession(true);
        }
        if (allowGuest) {
          if (!cancelled) setAuthorized(true);
          return;
        }
        if (!cancelled) setAuthorized(false);
        const target =
          fallbackUrl ||
          `/${lang}/auth/login?redirect=${encodeURIComponent(pathname || `/${lang}`)}`;
        router.replace(target);
        return;
      }

      try {
        const verifiedUser = await fetchCurrentUser(token);
        if (cancelled) return;

        const userRole = verifiedUser?.role as UserRole | undefined;
        if (!verifiedUser || !userRole) {
          throw new Error('Invalid user session');
        }

        // Keep localStorage and cookies aligned with the database's live user record
        const prevUserRaw = localStorage.getItem('eqdili_user');
        let shouldNotify = false;
        if (prevUserRaw) {
          try {
            const prevUser = JSON.parse(prevUserRaw);
            shouldNotify =
              prevUser?.role !== verifiedUser.role ||
              prevUser?.id !== verifiedUser.id ||
              prevUser?.fullName !== verifiedUser.fullName ||
              prevUser?.emailVerified !== verifiedUser.emailVerified ||
              prevUser?.emailVerifiedAt !== verifiedUser.emailVerifiedAt;
          } catch {
            shouldNotify = true;
          }
        } else {
          shouldNotify = true;
        }
        setAuthSession(token, verifiedUser, !shouldNotify);

        if (allowedList.includes(userRole)) {
          setAuthorized(true);
        } else {
          setAuthorized(false);
          redirectUnauthorizedRole(userRole);
        }
      } catch {
        if (cancelled) return;
        clearAuthSession();
        if (allowGuest) {
          setAuthorized(true);
          return;
        }
        setAuthorized(false);
        const target =
          fallbackUrl ||
          `/${lang}/auth/login?redirect=${encodeURIComponent(pathname || `/${lang}`)}`;
        router.replace(target);
      }
    };

    verifyAccess();

    return () => {
      cancelled = true;
    };
  }, [allowedRolesKey, allowGuest, fallbackUrl, lang, pathname, router]);

  if (authorized === null) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-9 h-9 border-3 border-primary-container border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-text-secondary animate-pulse">
          {lang === 'ar'
            ? 'جاري التحقق من الصلاحيات...'
            : lang === 'fr'
            ? 'Vérification des accès...'
            : 'Verifying permissions...'}
        </p>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
