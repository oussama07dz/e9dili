'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useParams, usePathname } from 'next/navigation';
import { resolveLanguage } from '@/lib/translations';

interface RoleGuardProps {
  allowedRoles: Array<'PRO' | 'CUSTOMER' | 'ADMIN'>;
  fallbackUrl?: string;
  children: React.ReactNode;
}

export default function RoleGuard({
  allowedRoles,
  fallbackUrl,
  children,
}: RoleGuardProps) {
  const router = useRouter();
  const params = useParams();
  const pathname = usePathname();
  const rawLang = params?.lang as string;
  const lang = resolveLanguage(rawLang);

  const [authorized, setAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('eqdili_token');
    const userStr = localStorage.getItem('eqdili_user');

    if (!token || !userStr) {
      setAuthorized(false);
      const target = fallbackUrl || `/${lang}/auth/login?redirect=${encodeURIComponent(pathname || `/${lang}`)}`;
      router.replace(target);
      return;
    }

    try {
      const user = JSON.parse(userStr);
      const userRole = user.role as 'PRO' | 'CUSTOMER' | 'ADMIN';

      if (allowedRoles.includes(userRole)) {
        setAuthorized(true);
      } else {
        setAuthorized(false);
        if (userRole === 'CUSTOMER' && allowedRoles.includes('PRO')) {
          router.replace(`/${lang}/profile?notice=pro_only`);
        } else if (allowedRoles.includes('ADMIN')) {
          router.replace(`/${lang}?notice=unauthorized`);
        } else {
          router.replace(fallbackUrl || `/${lang}`);
        }
      }
    } catch {
      setAuthorized(false);
      router.replace(fallbackUrl || `/${lang}/auth/login`);
    }
  }, [allowedRoles, fallbackUrl, lang, pathname, router]);

  if (authorized === null) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-9 h-9 border-3 border-primary-container border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-text-secondary animate-pulse">
          {lang === 'ar' ? 'جاري التحقق من الصلاحيات...' : lang === 'fr' ? 'Vérification des accès...' : 'Verifying permissions...'}
        </p>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
