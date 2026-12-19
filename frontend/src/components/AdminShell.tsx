'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Language, translations } from '@/lib/translations';
import { clearAuthSession } from '@/lib/api';
import { EqdiliMark } from './EqdiliMark';

interface AdminShellProps {
  lang: Language;
  activeTab: 'kyc' | 'slips' | 'wilayas';
  onSelectTab: (tab: 'kyc' | 'slips' | 'wilayas') => void;
  pendingKycCount: number;
  pendingSlipsCount: number;
  children: React.ReactNode;
}

export default function AdminShell({
  lang,
  activeTab,
  onSelectTab,
  pendingKycCount,
  pendingSlipsCount,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = translations[lang] || translations.ar;
  const [adminUser, setAdminUser] = useState<any>(null);

  useEffect(() => {
    try {
      const u = localStorage.getItem('eqdili_user');
      if (u) setAdminUser(JSON.parse(u));
    } catch {
      // ignore
    }
  }, []);

  const switchLanguage = (nextLang: Language) => {
    if (nextLang === lang) return;
    const segs = (pathname || '').split('/').filter(Boolean);
    if (['ar', 'fr', 'en'].includes(segs[0])) {
      segs[0] = nextLang;
    } else {
      segs.unshift(nextLang);
    }
    router.push('/' + segs.join('/'));
  };

  const handleLogout = async () => {
    await clearAuthSession();
    router.push(`/${lang}`);
  };

  const operatorName =
    adminUser?.fullName || (lang === 'ar' ? 'مشرف العمليات' : 'Admin Operator');

  return (
    <div className="min-h-screen flex flex-col bg-surface-warm text-text-primary antialiased">
      {/* Unified TopAppBar matching ProShell geometry */}
      <header className="sticky top-0 z-40 w-full bg-surface-container-lowest shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              href={`/${lang}/admin`}
              className="flex items-center gap-2.5 rounded-lg px-1 py-1"
            >
              <EqdiliMark className="w-9 h-9" />
              <span className="text-xl font-bold tracking-tight text-primary">
                {t.brand}
              </span>
            </Link>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-star" />
              <span>{t.adminPortal}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-surface-subtle">
              <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary flex items-center justify-center text-xs font-bold">
                {operatorName.slice(0, 2).toUpperCase()}
              </div>
              <div className="text-start">
                <div className="text-xs font-semibold text-text-primary leading-tight">
                  {operatorName}
                </div>
                <div className="text-[11px] text-text-secondary leading-tight">
                  {lang === 'ar' ? 'إدارة التحقق والعمليات' : 'Verification & Ops'}
                </div>
              </div>
            </div>

            <div className="flex items-center border border-border-subtle rounded-lg p-0.5 bg-surface-subtle text-[11px] sm:text-xs">
              {(['ar', 'fr', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLanguage(code)}
                  className={`px-2 sm:px-2.5 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${
                    lang === code
                      ? 'bg-surface-canvas text-primary shadow-xs'
                      : 'text-text-secondary hover:text-primary'
                  }`}
                >
                  {code === 'ar' ? 'عربي' : code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Unified Sidebar matching ProShell */}
        <aside className="w-full lg:w-64 shrink-0">
          <nav
            aria-label={lang === 'ar' ? 'القائمة الرئيسية للإدارة' : 'Admin Navigation'}
            className="bg-surface-container-lowest rounded-xl p-3 elevation-1 sticky top-24 flex flex-col gap-2"
          >
            <div className="px-3 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">
              {lang === 'ar' ? 'إدارة المنصة' : 'Platform Admin'}
            </div>

            <ul className="space-y-1">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('kyc')}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg flex items-center justify-between transition-colors ${
                    activeTab === 'kyc'
                      ? 'bg-primary-container text-on-primary font-bold text-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium text-sm'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={activeTab === 'kyc' ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      badge
                    </span>
                    <span>{lang === 'ar' ? 'مراجعة الحرفيين' : lang === 'fr' ? 'Validation KYC' : 'KYC Review'}</span>
                  </span>
                  {pendingKycCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-xs font-bold">
                      {pendingKycCount}
                    </span>
                  )}
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('slips')}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg flex items-center justify-between transition-colors ${
                    activeTab === 'slips'
                      ? 'bg-primary-container text-on-primary font-bold text-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium text-sm'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={activeTab === 'slips' ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    >
                      receipt_long
                    </span>
                    <span>{lang === 'ar' ? 'إيصالات بريدي موب' : lang === 'fr' ? 'Reçus BaridiMob' : 'BaridiMob Slips'}</span>
                  </span>
                  {pendingSlipsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-xs font-bold">
                      {pendingSlipsCount}
                    </span>
                  )}
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => onSelectTab('wilayas')}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg flex items-center gap-3 transition-colors ${
                    activeTab === 'wilayas'
                      ? 'bg-primary-container text-on-primary font-bold text-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium text-sm'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    style={activeTab === 'wilayas' ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  >
                    map
                  </span>
                  <span>{lang === 'ar' ? 'المناطق المتاحة' : lang === 'fr' ? 'Zones & Wilayas' : 'Active Areas'}</span>
                </button>
              </li>
            </ul>

            <div className="mt-2 pt-3 border-t border-border-subtle px-3 py-1 space-y-3">
              <div className="flex items-center gap-2 text-text-secondary text-xs">
                <span className="material-symbols-outlined text-[16px] text-secondary">lock</span>
                <span>{lang === 'ar' ? 'بيانات الهوية محمية ومشفرة' : 'ID data encrypted & protected'}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 py-2 rounded-lg text-error hover:bg-error-container/30 text-xs font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                <span>{t.logout}</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* Primary Operations Content */}
        <main className="flex-1 min-w-0 flex flex-col gap-6">{children}</main>
      </div>
    </div>
  );
}
