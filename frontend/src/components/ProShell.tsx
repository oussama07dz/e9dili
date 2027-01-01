'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Language, translations } from '@/lib/translations';
import { clearAuthSession, fetchProProfile, fetchKycStatus, getFileUrl } from '@/lib/api';
import { useStoredUser } from '@/hooks/useStoredUser';
import { useChatUnreadCount } from '@/hooks/useChatUnreadCount';
import type { ProProfileSummary } from '@/lib/types';
import { EqdiliMark } from './EqdiliMark';
import EmailVerificationBanner from './EmailVerificationBanner';

interface ProShellProps {
  lang: Language;
  activeNav: 'leads' | 'messages' | 'wallet' | 'coverage' | 'profile';
  creditsOverride?: number;
  kycStatusOverride?: string;
  children: React.ReactNode;
}

export default function ProShell({
  lang,
  activeNav,
  creditsOverride,
  kycStatusOverride,
  children,
}: ProShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = translations[lang] || translations.ar;

  const user = useStoredUser(false);
  const unreadChatCount = useChatUnreadCount(true);
  const [proProfile, setProProfile] = useState<ProProfileSummary | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(creditsOverride === undefined);
  const [fetchedKycStatus, setFetchedKycStatus] = useState<string>('UNSUBMITTED');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const kycStatus = kycStatusOverride || fetchedKycStatus;

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      fetchProProfile(token)
        .then((p) => {
          if (active && p) setProProfile(p);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setProfileLoading(false);
        });
      fetchKycStatus(token)
        .then((k) => {
          if (active && k?.kycStatus) setFetchedKycStatus(k.kycStatus);
        })
        .catch(() => {});
    } else {
      queueMicrotask(() => {
        if (active) setProfileLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const resolvedCredits =
    creditsOverride !== undefined
      ? creditsOverride
      : proProfile?.walletBalanceCredits ?? user?.proProfile?.walletBalanceCredits;
  const effectiveCreditsDisplay =
    resolvedCredits !== undefined ? String(resolvedCredits) : profileLoading ? '...' : '0';

  const displayName =
    proProfile?.businessName ||
    user?.fullName ||
    (lang === 'ar' ? 'حرفي اقضيلي' : 'Artisan Eqdili');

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

  const navItems = [
    {
      key: 'leads' as const,
      href: `/${lang}/pro`,
      icon: 'work',
      label: lang === 'ar' ? 'فرص العمل' : lang === 'fr' ? 'Opportunités' : 'Leads',
      badge: 0,
    },
    {
      key: 'messages' as const,
      href: `/${lang}/chat`,
      icon: 'chat_bubble',
      label: t.messagesNav,
      badge: unreadChatCount,
    },
    {
      key: 'wallet' as const,
      href: `/${lang}/pro/wallet`,
      icon: 'account_balance_wallet',
      label: lang === 'ar' ? 'محفظتي' : lang === 'fr' ? 'Portefeuille' : 'Wallet',
      badge: 0,
    },
    {
      key: 'coverage' as const,
      href: `/${lang}/pro/profile`,
      icon: 'map',
      label: lang === 'ar' ? 'خدماتي ونطاقي' : lang === 'fr' ? 'Services & Zone' : 'Services & Area',
      badge: 0,
    },
    {
      key: 'profile' as const,
      href: `/${lang}/profile`,
      icon: 'person',
      label: lang === 'ar' ? 'ملفي المهني' : lang === 'fr' ? 'Mon Profil' : 'My Profile',
      badge: 0,
    },
  ];

  const kycBadgeLabel =
    kycStatus === 'APPROVED'
      ? lang === 'ar' ? 'حساب موثّق' : lang === 'fr' ? 'Compte vérifié' : 'Verified Pro'
      : kycStatus === 'PENDING'
      ? lang === 'ar' ? 'قيد المراجعة' : lang === 'fr' ? 'En attente KYC' : 'KYC Pending'
      : lang === 'ar' ? 'بحاجة لتوثيق' : lang === 'fr' ? 'KYC requis' : 'Unverified';

  const kycBadgeColors =
    kycStatus === 'APPROVED'
      ? 'bg-amber-bg text-on-tertiary-fixed-variant'
      : kycStatus === 'PENDING'
      ? 'bg-primary-fixed text-on-primary-fixed-variant'
      : 'bg-error-container text-on-error-container';

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface antialiased">
      {/* Unified TopAppBar */}
      <header className="sticky top-0 z-40 w-full bg-surface-container-lowest shadow-sm">
        <div className="max-w-[1440px] mx-auto flex justify-between items-center w-full px-4 sm:px-6 h-16 gap-3">
          {/* Start side: Drawer button (mobile) + Brand + Identity/KYC */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={lang === 'ar' ? 'فتح القائمة' : lang === 'fr' ? 'Ouvrir le menu' : 'Open menu'}
              className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-primary hover:bg-surface-subtle transition-colors shrink-0"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>

            <Link
              href={`/${lang}/pro`}
              className="flex items-center gap-2 rounded-lg px-1 py-1 shrink-0"
            >
              <EqdiliMark className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
              <span className="text-lg sm:text-xl font-bold tracking-tight text-primary whitespace-nowrap">
                {t.brand}
              </span>
            </Link>

            <div className="hidden lg:flex items-center gap-3 ps-4 border-s border-border-subtle min-w-0">
              <span className="text-sm font-semibold text-text-primary truncate max-w-[220px]">
                {displayName}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${kycBadgeColors}`}>
                <span
                  className="material-symbols-outlined text-[14px]"
                  style={kycStatus === 'APPROVED' ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  verified
                </span>
                <span>{kycBadgeLabel}</span>
              </span>
            </div>
          </div>

          {/* End side: Credit Balance Pill + Top-up + 3-Language Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <Link
              href={`/${lang}/pro/wallet`}
              className="flex items-center gap-1.5 sm:gap-2 bg-surface-tint-teal px-2.5 sm:px-3 py-1.5 rounded-full hover:bg-secondary-container/50 transition-colors"
              title={t.walletBalance}
            >
              <span className="material-symbols-outlined text-[17px] sm:text-[18px] text-secondary shrink-0">
                account_balance_wallet
              </span>
              <span className="sm:hidden text-xs font-bold text-primary whitespace-nowrap tabular-nums">
                {effectiveCreditsDisplay}
              </span>
              <span className="hidden sm:inline text-xs sm:text-sm font-semibold text-primary whitespace-nowrap tabular-nums">
                {lang === 'ar'
                  ? `الرصيد: ${effectiveCreditsDisplay} نقطة`
                  : `${effectiveCreditsDisplay} ${t.points}`}
              </span>
              <span className="hidden md:inline-flex bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-semibold px-3 py-1 rounded-full transition-colors">
                {lang === 'ar' ? 'شحن الرصيد' : lang === 'fr' ? 'Recharger' : 'Top up'}
              </span>
            </Link>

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
                  {code === 'ar' ? (
                    <>
                      <span className="sm:hidden">ع</span>
                      <span className="hidden sm:inline">عربي</span>
                    </>
                  ) : (
                    code.toUpperCase()
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex gap-6 px-4 sm:px-6 py-6 pb-24 md:pb-8">
        {/* Unified Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-64 shrink-0">
          <div className="bg-surface-container-lowest rounded-xl p-3 elevation-1 sticky top-24 flex flex-col gap-3">
            {/* Compact Artisan Profile Strip */}
            <div className="flex items-center gap-3 px-2 pb-3 border-b border-border-subtle">
              {user?.avatarUrl ? (
                <Image
                  src={getFileUrl(user.avatarUrl)}
                  alt={displayName}
                  width={40}
                  height={40}
                  unoptimized
                  className="w-10 h-10 rounded-full object-cover border border-border-subtle shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary flex items-center justify-center font-bold text-sm shrink-0">
                  {displayName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-text-primary truncate">{displayName}</p>
                <p className="text-[11px] text-text-secondary truncate">{kycBadgeLabel}</p>
              </div>
            </div>

            {/* 5 Consistent Nav Items */}
            <nav aria-label={lang === 'ar' ? 'القائمة الرئيسية' : 'Main menu'} className="space-y-1">
              {navItems.map((item) => {
                const isActive = activeNav === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center justify-between gap-2 px-3.5 py-3 rounded-lg transition-all ${
                      isActive
                        ? 'bg-secondary-container text-on-secondary-container font-bold text-[15px]'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-medium text-sm'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span
                        className="material-symbols-outlined text-[22px] shrink-0"
                        style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center shrink-0">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-border-subtle">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-error hover:bg-error-container/30 text-sm font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">logout</span>
                <span>{t.logout}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main View Canvas */}
        <main className="flex-1 min-w-0">
          <EmailVerificationBanner lang={lang} user={user} className="mb-5" />
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-forest-dark/40"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full bg-surface-container-lowest py-6 px-4 flex flex-col shadow-xl">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-border-subtle">
              <div className="flex items-center gap-2">
                <EqdiliMark className="w-8 h-8" />
                <span className="text-lg font-bold text-primary">{t.brand}</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-text-secondary hover:bg-surface-subtle"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <nav className="flex flex-col gap-1 flex-1">
              {navItems.map((item) => {
                const isActive = activeNav === item.key;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[46px] flex items-center justify-between gap-2 px-3 rounded-lg transition-all ${
                      isActive
                        ? 'bg-secondary-container text-on-secondary-container font-bold'
                        : 'text-text-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="material-symbols-outlined text-[22px] shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center shrink-0">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] flex items-center gap-3 px-3 rounded-lg text-error hover:bg-error-container/30 font-semibold text-sm"
            >
              <span className="material-symbols-outlined text-[20px]">logout</span>
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile BottomNavBar */}
      <nav
        aria-label={lang === 'ar' ? 'التنقل السفلي' : 'Bottom navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex justify-around items-center px-1 py-1.5 bg-surface-container-lowest shadow-[0_-4px_16px_rgba(11,59,72,0.08)] border-t border-border-subtle"
      >
        {navItems.map((item) => {
          const isActive = activeNav === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              className={`relative flex flex-col items-center justify-center rounded-xl px-1.5 py-1.5 min-h-[48px] min-w-[56px] max-w-[78px] flex-1 transition-all ${
                isActive
                  ? 'bg-secondary-container text-on-secondary-container font-bold'
                  : 'text-on-surface-variant'
              }`}
            >
              <span className="relative">
                <span
                  className="material-symbols-outlined text-[21px]"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  {item.icon}
                </span>
                {item.badge > 0 && (
                  <span className="absolute -top-1 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-primary-container text-on-primary text-[9px] font-bold flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold mt-0.5 truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
