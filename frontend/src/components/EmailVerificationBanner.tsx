'use client';

import React from 'react';
import Link from 'next/link';
import { Language, translations } from '@/lib/translations';
import { useStoredUser } from '@/hooks/useStoredUser';
import type { AuthUser } from '@/lib/types';

interface EmailVerificationBannerProps {
  lang: Language;
  user?: AuthUser | null;
  className?: string;
}

export default function EmailVerificationBanner({
  lang,
  user: userProp,
  className = '',
}: EmailVerificationBannerProps) {
  const storedUser = useStoredUser(false);
  const user = userProp !== undefined ? userProp : storedUser;
  const t = translations[lang] || translations.ar;

  if (!user || !user.email || user.emailVerifiedAt || user.emailVerified) {
    return null;
  }

  const verifyHref = `/${lang}/auth/verify-email?email=${encodeURIComponent(user.email)}`;

  return (
    <div
      role="status"
      className={`bg-amber-bg/60 border border-amber-star/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-amber-bg text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[20px]">mark_email_unread</span>
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-on-tertiary-fixed">
            {t.emailVerifyBannerTitle}
          </h2>
          <p className="text-xs text-on-tertiary-fixed-variant mt-0.5 leading-relaxed">
            {t.emailVerifyBannerDesc}{' '}
            <span className="font-semibold ltr-override inline-block" dir="ltr">
              ({user.email})
            </span>
          </p>
        </div>
      </div>

      <Link
        href={verifyHref}
        className="min-h-[42px] px-4 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shrink-0"
      >
        <span>{t.emailVerifyBannerCta}</span>
        <span className="material-symbols-outlined text-[16px]">
          {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
        </span>
      </Link>
    </div>
  );
}
