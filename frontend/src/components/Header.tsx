'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { translations, Language, formatWilayaName } from '@/lib/translations';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { useStoredUser } from '@/hooks/useStoredUser';
import { useChatUnreadCount } from '@/hooks/useChatUnreadCount';
import { getFileUrl, clearAuthSession, fetchWilayas } from '@/lib/api';
import { EqdiliMark } from './EqdiliMark';
import AuthModal from './AuthModal';
import {
  Download,
  User,
  LogOut,
  ChevronDown,
  PlusCircle,
  ClipboardList,
  Wallet,
  Settings,
  ShieldAlert,
  Wrench,
  MapPin,
  MessageSquare,
} from 'lucide-react';

export default function Header({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.ar;
  const pathname = usePathname();
  const router = useRouter();
  const { isInstallable, triggerInstall } = usePwaInstall();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const currentUser = useStoredUser(true);
  const segments = (pathname || '').split('/').filter(Boolean);
  const subRoute = segments.slice(1).join('/');
  const isChatRoute = subRoute === 'chat' || subRoute.startsWith('chat/');
  const isWorkspaceShellRoute =
    subRoute === 'pro' ||
    subRoute.startsWith('pro/') ||
    subRoute === 'admin' ||
    subRoute.startsWith('admin/') ||
    (isChatRoute && currentUser?.role === 'PRO');

  const canUseChat =
    !isWorkspaceShellRoute &&
    (currentUser?.role === 'CUSTOMER' || currentUser?.role === 'PRO');
  const unreadChatCount = useChatUnreadCount(Boolean(canUseChat));
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setUserMenuOpen(false);
  }
  const [activeWilayaLabel, setActiveWilayaLabel] = useState<string>(
    lang === 'ar' ? 'الجزائر' : lang === 'fr' ? 'Algérie' : 'Algeria'
  );
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchWilayas(true).then((wList) => {
      if (!Array.isArray(wList) || wList.length === 0) return;
      if (wList.length === 1) {
        setActiveWilayaLabel(formatWilayaName(wList[0], lang));
      } else {
        setActiveWilayaLabel(
          lang === 'ar'
            ? `${wList.length} ولايات نشطة`
            : lang === 'fr'
            ? `${wList.length} wilayas actives`
            : `${wList.length} active wilayas`,
        );
      }
    }).catch(() => {});

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [lang]);

  // Pro and Admin routes (and Pro users inside /chat) use their own unified authenticated shell (ProShell / AdminShell)
  if (isWorkspaceShellRoute) {
    return null;
  }

  // Focused mobile wizard/chat pages render their own compact Stitch top bar on mobile
  const isFocusedMobileFlow =
    subRoute === 'request' || subRoute.startsWith('request/') || subRoute.startsWith('chat/');

  const switchLanguage = (newLang: Language) => {
    if (newLang === lang) return;
    const segs = (pathname || '').split('/').filter(Boolean);
    if (['ar', 'fr', 'en'].includes(segs[0])) {
      segs[0] = newLang;
    } else {
      segs.unshift(newLang);
    }
    router.push('/' + segs.join('/'));
  };

  const handleLogout = async () => {
    await clearAuthSession();
    setUserMenuOpen(false);
    router.push(`/${lang}`);
  };

  const getProBadgeLabel = () => {
    const kycStatus = currentUser?.proProfile?.kycStatus;
    if (kycStatus === 'APPROVED') return t.rolePro;
    if (kycStatus === 'PENDING') {
      return lang === 'ar'
        ? 'التوثيق قيد المراجعة'
        : lang === 'fr'
        ? 'KYC en attente'
        : 'KYC Pending';
    }
    return lang === 'ar'
      ? 'بحاجة لتوثيق'
      : lang === 'fr'
      ? 'Non vérifié'
      : 'Unverified Pro';
  };

  const getRoleBadge = () => {
    if (!currentUser) return null;
    if (currentUser.role === 'ADMIN') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-bg text-on-tertiary-fixed-variant">
          {t.roleAdmin}
        </span>
      );
    }
    if (currentUser.role === 'PRO') {
      const approved = currentUser?.proProfile?.kycStatus === 'APPROVED';
      return (
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            approved
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-bg text-on-tertiary-fixed-variant'
          }`}
        >
          {getProBadgeLabel()}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary-container text-on-secondary-container">
        {t.roleCustomer}
      </span>
    );
  };

  const getUserInitials = () => {
    if (!currentUser?.fullName) return 'U';
    const parts = currentUser.fullName.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return currentUser.fullName.slice(0, 2).toUpperCase();
  };

  const nextLang: Language = lang === 'ar' ? 'fr' : lang === 'fr' ? 'en' : 'ar';

  return (
    <>
      <header
        className={`sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-sandBorder ${
          isFocusedMobileFlow ? 'hidden md:block' : ''
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          {/* Start side: Brand Emblem + Active Wilaya Pill */}
          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              href={`/${lang}`}
              aria-label={t.brand}
              className="flex items-center gap-2.5 min-h-[44px] px-1 rounded-lg group"
            >
              <EqdiliMark className="w-9 h-9" />
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-tealPalm">
                {t.brand}
              </span>
            </Link>

            <div className="hidden sm:flex items-center gap-1.5 bg-sandLight border border-sandBorder rounded-full px-3.5 py-1.5 min-h-[38px] text-xs font-semibold text-inkPrimary">
              <MapPin className="w-3.5 h-3.5 text-tealPalm shrink-0" />
              <span>{activeWilayaLabel}</span>
            </div>
          </div>

          {/* Center Navigation Links (Desktop) */}
          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Navigation'}
            className="hidden lg:flex items-center gap-7"
          >
            {currentUser?.role === 'CUSTOMER' ? (
              <>
                <Link
                  href={`/${lang}`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <ClipboardList className="w-4 h-4 text-secondary" />
                  <span>{t.myRequests}</span>
                </Link>
                <Link
                  href={`/${lang}/request`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4 text-secondary" />
                  <span>{t.postNewRequest}</span>
                </Link>
                <Link
                  href={`/${lang}/chat`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4 text-secondary" />
                  <span>{t.messagesNav}</span>
                  {unreadChatCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </Link>
              </>
            ) : currentUser?.role === 'PRO' ? (
              <>
                <Link
                  href={`/${lang}/pro`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <Wrench className="w-4 h-4 text-secondary" />
                  <span>{t.chantiers}</span>
                </Link>
                <Link
                  href={`/${lang}/chat`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4 text-secondary" />
                  <span>{t.messagesNav}</span>
                  {unreadChatCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </Link>
                <Link
                  href={`/${lang}/pro/wallet`}
                  className="text-sm font-semibold text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center gap-1.5"
                >
                  <Wallet className="w-4 h-4 text-secondary" />
                  <span>{t.walletBalance}</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href={`/${lang}#services`}
                  className="text-sm font-medium text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center"
                >
                  {lang === 'ar' ? 'الخدمات' : lang === 'fr' ? 'Services' : 'Services'}
                </Link>
                <Link
                  href={`/${lang}#how-it-works`}
                  className="text-sm font-medium text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center"
                >
                  {lang === 'ar' ? 'كيف تعمل' : lang === 'fr' ? 'Comment ça marche' : 'How it works'}
                </Link>
                <Link
                  href={`/${lang}/auth/register/pro`}
                  className="text-sm font-medium text-inkSecondary hover:text-tealPalm transition-colors py-2 min-h-[44px] flex items-center"
                >
                  {lang === 'ar' ? 'للحرفيين' : lang === 'fr' ? 'Pour les artisans' : 'For Artisans'}
                </Link>
              </>
            )}
          </nav>

          {/* End side: Language Switch, Auth/User, Primary CTA */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Compact Mobile Location Pill */}
            <span className="sm:hidden inline-flex items-center gap-1 bg-surface-tint-teal text-primary-container px-2.5 py-1.5 rounded-full text-xs font-semibold">
              <span className="material-symbols-outlined text-[15px] text-secondary">location_on</span>
              <span className="max-w-[76px] truncate">{activeWilayaLabel.replace('ولاية ', '')}</span>
            </span>

            {/* Language Switcher: Compact button on mobile, 3-pill on desktop */}
            <button
              type="button"
              onClick={() => switchLanguage(nextLang)}
              aria-label="Switch language"
              className="md:hidden min-h-[40px] px-2.5 rounded-lg border border-sandBorder bg-white text-xs font-semibold text-inkSecondary hover:bg-sandLight transition-colors"
            >
              {lang === 'ar' ? 'FR' : lang === 'fr' ? 'EN' : 'عربي'}
            </button>

            <div className="hidden md:flex items-center border border-sandBorder rounded-lg p-0.5 bg-sandLight text-xs">
              {(['ar', 'fr', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLanguage(code)}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-all ${
                    lang === code
                      ? 'bg-white text-tealPalm shadow-xs'
                      : 'text-inkSecondary hover:text-inkPrimary'
                  }`}
                >
                  {code === 'ar' ? 'عربي' : code.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Deferred PWA Install */}
            {isInstallable && (
              <button
                type="button"
                onClick={triggerInstall}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-tint-teal text-secondary border border-secondary-container hover:bg-secondary-container/40 text-xs font-semibold transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.installApp}</span>
              </button>
            )}

            {currentUser ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-sandLight hover:bg-surface-container border border-sandBorder transition-all cursor-pointer min-h-[44px]"
                >
                  {currentUser.avatarUrl ? (
                    <Image
                      src={getFileUrl(currentUser.avatarUrl)}
                      alt={currentUser.fullName || 'User'}
                      width={28}
                      height={28}
                      unoptimized
                      className="w-7 h-7 rounded-full object-cover border border-border-strong"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-tealPalm text-white flex items-center justify-center font-bold text-xs">
                      {getUserInitials()}
                    </div>
                  )}
                  <div className="hidden sm:flex flex-col text-start">
                    <span className="text-xs font-bold text-inkPrimary max-w-[110px] truncate leading-tight">
                      {currentUser.fullName}
                    </span>
                    <span className="text-[10px] text-inkMuted leading-none">
                      {currentUser.role === 'PRO'
                        ? getProBadgeLabel()
                        : currentUser.role === 'ADMIN'
                        ? t.roleAdmin
                        : t.roleCustomer}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-inkMuted" />
                </button>

                {userMenuOpen && (
                  <div className="absolute end-0 mt-2 w-64 rounded-xl bg-white shadow-xl border border-sandBorder py-2 z-50">
                    <div className="px-4 py-3 border-b border-sandBorder">
                      <div className="flex items-center gap-3">
                        {currentUser.avatarUrl ? (
                          <Image
                            src={getFileUrl(currentUser.avatarUrl)}
                            alt={currentUser.fullName || 'User'}
                            width={40}
                            height={40}
                            unoptimized
                            className="w-10 h-10 rounded-full object-cover border border-border-strong"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-tealPalm text-white flex items-center justify-center font-bold text-sm">
                            {getUserInitials()}
                          </div>
                        )}
                        <div className="overflow-hidden">
                          <p className="text-xs font-bold text-inkPrimary truncate">
                            {currentUser.fullName}
                          </p>
                          <p className="text-[11px] text-inkMuted truncate">
                            {currentUser.email || currentUser.phoneNumber || ''}
                          </p>
                          <div className="mt-1">{getRoleBadge()}</div>
                        </div>
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        href={`/${lang}/profile`}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                      >
                        <User className="w-4 h-4 text-secondary" />
                        <span>{t.profileTitle}</span>
                      </Link>

                      {currentUser.role === 'CUSTOMER' && (
                        <>
                          <Link
                            href={`/${lang}`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <ClipboardList className="w-4 h-4 text-secondary" />
                            <span>{t.myRequests}</span>
                          </Link>
                          <Link
                            href={`/${lang}/chat`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <span className="flex items-center gap-2.5">
                              <MessageSquare className="w-4 h-4 text-secondary" />
                              <span>{t.messagesNav}</span>
                            </span>
                            {unreadChatCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center">
                                {unreadChatCount > 99 ? '99+' : unreadChatCount}
                              </span>
                            )}
                          </Link>
                        </>
                      )}

                      {currentUser.role === 'PRO' && (
                        <>
                          <Link
                            href={`/${lang}/pro`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <Wrench className="w-4 h-4 text-secondary" />
                            <span>{t.clientLeadsBoard}</span>
                          </Link>
                          <Link
                            href={`/${lang}/chat`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <span className="flex items-center gap-2.5">
                              <MessageSquare className="w-4 h-4 text-secondary" />
                              <span>{t.messagesNav}</span>
                            </span>
                            {unreadChatCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center">
                                {unreadChatCount > 99 ? '99+' : unreadChatCount}
                              </span>
                            )}
                          </Link>
                          <Link
                            href={`/${lang}/pro/wallet`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <Wallet className="w-4 h-4 text-secondary" />
                            <span>{t.walletBalance}</span>
                          </Link>
                          <Link
                            href={`/${lang}/pro/profile`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-inkPrimary hover:bg-sandLight transition-colors"
                          >
                            <Settings className="w-4 h-4 text-secondary" />
                            <span>{t.servicesAndCoverage}</span>
                          </Link>
                        </>
                      )}

                      {currentUser.role === 'ADMIN' && (
                        <Link
                          href={`/${lang}/admin`}
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-tealPalm hover:bg-surface-tint-teal transition-colors"
                        >
                          <ShieldAlert className="w-4 h-4 text-tealPalm" />
                          <span>{t.adminPanel}</span>
                        </Link>
                      )}
                    </div>

                    <div className="pt-1 border-t border-sandBorder mt-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-error hover:bg-error-container/30 transition-colors text-start"
                      >
                        <LogOut className="w-4 h-4 text-error" />
                        <span>{t.logout}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href={`/${lang}/auth/login`}
                  className="inline-flex items-center justify-center min-h-[40px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold text-inkPrimary hover:text-tealPalm transition-colors whitespace-nowrap"
                >
                  {t.login}
                </Link>
                <Link
                  href={`/${lang}/request`}
                  className="hidden sm:inline-flex items-center justify-center min-h-[42px] px-4 sm:px-5 rounded-xl bg-tealPalm text-white text-xs sm:text-sm font-semibold hover:bg-tealPalmHover transition-colors shadow-xs whitespace-nowrap"
                >
                  {lang === 'ar' ? 'اطلب عروض الأسعار' : lang === 'fr' ? 'Demander un devis' : 'Request Quotes'}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {authModalOpen && !currentUser && (
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          lang={lang}
          onSuccess={() => {
            window.dispatchEvent(new Event('auth-change'));
          }}
        />
      )}
    </>
  );
}
