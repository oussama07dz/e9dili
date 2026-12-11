'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { translations, Language } from '@/lib/translations';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { getFileUrl, clearAuthSession } from '@/lib/api';
import AuthModal from './AuthModal';
import {
  Globe,
  Wrench,
  Download,
  LogIn,
  UserCheck,
  Shield,
  User,
  LogOut,
  ChevronDown,
  Menu,
  X,
  PlusCircle,
  ClipboardList,
  Wallet,
  Settings,
  ShieldAlert,
} from 'lucide-react';

export default function Header({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.fr;
  const pathname = usePathname();
  const router = useRouter();
  const { isInstallable, triggerInstall } = usePwaInstall();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const syncUser = () => {
    if (typeof window === 'undefined') return;
    const savedUser = localStorage.getItem('eqdili_user');
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch (e) {
        setCurrentUser(null);
      }
    } else {
      setCurrentUser(null);
    }
  };

  useEffect(() => {
    syncUser();
    window.addEventListener('auth-change', syncUser);
    window.addEventListener('storage', syncUser);

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('auth-change', syncUser);
      window.removeEventListener('storage', syncUser);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Close menus on route change
  useEffect(() => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  const switchLanguage = (newLang: Language) => {
    if (newLang === lang) return;
    const segments = pathname.split('/').filter(Boolean);
    if (['ar', 'fr', 'en'].includes(segments[0])) {
      segments[0] = newLang;
    } else {
      segments.unshift(newLang);
    }
    router.push('/' + segments.join('/'));
  };

  const handleLogout = () => {
    clearAuthSession();
    setCurrentUser(null);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    router.push(`/${lang}`);
    router.refresh();
  };

  const getRoleBadge = () => {
    if (!currentUser) return null;
    if (currentUser.role === 'ADMIN') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
          {t.roleAdmin}
        </span>
      );
    }
    if (currentUser.role === 'PRO') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
          {t.rolePro}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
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

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md shadow-[0_1px_8px_rgba(0,0,0,0.04)] border-b border-border-subtle">
        <div className="h-16 max-w-[1280px] mx-auto px-4 md:px-6 flex items-center justify-between">
          {/* Logo & Brand */}
          <div className="flex items-center gap-6">
            <Link href={`/${lang}`} className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-primary-container text-white flex items-center justify-center font-black text-xl shadow-sm group-hover:bg-brand-emerald transition-all">
                اق
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-xl text-primary tracking-tight">
                  {t.brand}
                </span>
                <span className="text-[10px] text-text-tertiary hidden sm:inline -mt-1 font-medium">
                  {t.wilayaBiskraCode}
                </span>
              </div>
            </Link>

            {/* Wilaya Pilot Badge */}
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-tint-teal border border-secondary-container text-secondary text-xs font-semibold">
              <Shield className="w-3.5 h-3.5 text-secondary" />
              <span>{t.wilayaBiskraPilot}</span>
            </div>
          </div>

          {/* Center Navigation Links based on Role */}
          <div className="hidden md:flex items-center gap-4">
            {currentUser?.role === 'CUSTOMER' && (
              <>
                <Link
                  href={`/${lang}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-surface-subtle"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-secondary" />
                  <span>{t.myRequests}</span>
                </Link>
                <Link
                  href={`/${lang}/request/reparation-climatiseur`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-primary-container hover:bg-brand-emerald transition-all py-1.5 px-3.5 rounded-full shadow-xs"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{t.postNewRequest}</span>
                </Link>
              </>
            )}

            {currentUser?.role === 'PRO' && (
              <>
                <Link
                  href={`/${lang}/pro`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-surface-subtle"
                >
                  <Wrench className="w-3.5 h-3.5 text-secondary" />
                  <span>{t.chantiers}</span>
                </Link>
                <Link
                  href={`/${lang}/pro/wallet`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-surface-subtle"
                >
                  <Wallet className="w-3.5 h-3.5 text-secondary" />
                  <span>{t.walletBalance}</span>
                  {currentUser.proProfile?.walletBalanceCredits !== undefined && (
                    <span className="ml-1 px-1.5 py-0.2 rounded-full bg-secondary/15 text-secondary text-[11px] font-mono">
                      {currentUser.proProfile.walletBalanceCredits} {t.points}
                    </span>
                  )}
                </Link>
                <Link
                  href={`/${lang}/pro/profile`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-surface-subtle"
                >
                  <Settings className="w-3.5 h-3.5 text-secondary" />
                  <span>{t.servicesAndCoverage}</span>
                </Link>
              </>
            )}

            {currentUser?.role === 'ADMIN' && (
              <Link
                href={`/${lang}/admin`}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 transition-colors py-1.5 px-3.5 rounded-full border border-purple-200"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{t.adminPortal}</span>
              </Link>
            )}
          </div>

          {/* Right Navigation & Actions */}
          <div className="flex items-center gap-3">
            {/* Language Switcher (AR / FR / EN) */}
            <div className="flex items-center border border-border-subtle rounded-full p-0.5 bg-surface-subtle text-xs">
              <button
                type="button"
                onClick={() => switchLanguage('ar')}
                className={`px-2 py-1 rounded-full font-bold transition-all ${
                  lang === 'ar'
                    ? 'bg-primary-container text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                عربي
              </button>
              <button
                type="button"
                onClick={() => switchLanguage('fr')}
                className={`px-2 py-1 rounded-full font-bold transition-all ${
                  lang === 'fr'
                    ? 'bg-primary-container text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => switchLanguage('en')}
                className={`px-2 py-1 rounded-full font-bold transition-all ${
                  lang === 'en'
                    ? 'bg-primary-container text-white shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                EN
              </button>
            </div>

            {/* Non-intrusive Deferred PWA Install Button */}
            {isInstallable && (
              <button
                type="button"
                onClick={triggerInstall}
                className="hidden xl:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-tint-teal text-secondary border border-secondary-container hover:bg-secondary-container/30 text-xs font-bold transition-all"
                title={t.installApp}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.installApp}</span>
              </button>
            )}

            {/* Authenticated User Menu Dropdown */}
            {currentUser ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-container border border-border-subtle transition-all cursor-pointer"
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={getFileUrl(currentUser.avatarUrl)}
                      alt={currentUser.fullName}
                      className="w-7 h-7 rounded-full object-cover border border-border-strong"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-primary-container text-white flex items-center justify-center font-bold text-xs">
                      {getUserInitials()}
                    </div>
                  )}
                  <div className="hidden sm:flex flex-col text-left rtl:text-right">
                    <span className="text-xs font-bold text-primary max-w-[110px] truncate leading-tight">
                      {currentUser.fullName}
                    </span>
                    <span className="text-[10px] text-text-tertiary leading-none">
                      {currentUser.role === 'PRO'
                        ? t.rolePro
                        : currentUser.role === 'ADMIN'
                        ? t.roleAdmin
                        : t.roleCustomer}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-text-tertiary" />
                </button>

                {/* Dropdown Menu */}
                {userMenuOpen && (
                  <div className="absolute right-0 rtl:left-0 rtl:right-auto mt-2 w-64 rounded-2xl bg-white shadow-xl border border-border-subtle py-2 z-50 animate-in fade-in zoom-in-95">
                    {/* User Summary Header */}
                    <div className="px-4 py-3 border-b border-border-subtle">
                      <div className="flex items-center gap-3">
                        {currentUser.avatarUrl ? (
                          <img
                            src={getFileUrl(currentUser.avatarUrl)}
                            alt={currentUser.fullName}
                            className="w-10 h-10 rounded-full object-cover border border-border-strong"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-primary-container text-white flex items-center justify-center font-bold text-sm">
                            {getUserInitials()}
                          </div>
                        )}
                        <div className="overflow-hidden">
                          <p className="text-xs font-bold text-primary truncate">
                            {currentUser.fullName}
                          </p>
                          <p className="text-[11px] text-text-tertiary truncate">
                            {currentUser.email || currentUser.phoneNumber || ''}
                          </p>
                          <div className="mt-1">{getRoleBadge()}</div>
                        </div>
                      </div>
                    </div>

                    {/* Menu Links */}
                    <div className="py-1">
                      <Link
                        href={`/${lang}/profile`}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-subtle transition-colors"
                      >
                        <User className="w-4 h-4 text-secondary" />
                        <span>{t.profileTitle}</span>
                      </Link>

                      {currentUser.role === 'CUSTOMER' && (
                        <Link
                          href={`/${lang}`}
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-subtle transition-colors"
                        >
                          <ClipboardList className="w-4 h-4 text-secondary" />
                          <span>{t.myRequests}</span>
                        </Link>
                      )}

                      {currentUser.role === 'PRO' && (
                        <>
                          <Link
                            href={`/${lang}/pro`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-subtle transition-colors"
                          >
                            <Wrench className="w-4 h-4 text-secondary" />
                            <span>{t.clientLeadsBoard}</span>
                          </Link>
                          <Link
                            href={`/${lang}/pro/wallet`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-subtle transition-colors"
                          >
                            <Wallet className="w-4 h-4 text-secondary" />
                            <span>{t.walletBalance}</span>
                          </Link>
                          <Link
                            href={`/${lang}/pro/profile`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-text-primary hover:bg-surface-subtle transition-colors"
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
                          className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-purple-700 hover:bg-purple-50 transition-colors"
                        >
                          <ShieldAlert className="w-4 h-4 text-purple-700" />
                          <span>{t.adminPanel}</span>
                        </Link>
                      )}
                    </div>

                    {/* Divider & Logout Button */}
                    <div className="pt-1 border-t border-border-subtle mt-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 transition-colors text-left rtl:text-right"
                      >
                        <LogOut className="w-4 h-4 text-red-600" />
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
                  className="inline-flex items-center justify-center px-3.5 md:px-4 py-2 rounded-full border border-border-strong hover:bg-surface-subtle text-text-primary text-xs md:text-sm font-semibold transition-all hover:border-text-secondary"
                >
                  <LogIn className="w-3.5 h-3.5 mr-1.5 rtl:ml-1.5 rtl:mr-0 inline text-text-secondary" />
                  <span>{t.login}</span>
                </Link>
                <Link
                  href={`/${lang}/auth/register`}
                  className="inline-flex items-center justify-center px-4 md:px-5 py-2 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs md:text-sm font-bold shadow-sm transition-all"
                >
                  <UserCheck className="w-3.5 h-3.5 mr-1.5 rtl:ml-1.5 rtl:mr-0 inline" />
                  <span>{t.signup}</span>
                </Link>
              </div>
            )}

            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl text-text-secondary hover:text-primary hover:bg-surface-subtle"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-border-subtle px-4 py-4 space-y-3 animate-in slide-in-from-top-4">
            {currentUser ? (
              <div className="space-y-2">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-surface-subtle">
                  {currentUser.avatarUrl ? (
                    <img
                      src={getFileUrl(currentUser.avatarUrl)}
                      alt={currentUser.fullName}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-primary-container text-white flex items-center justify-center font-bold text-sm">
                      {getUserInitials()}
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold text-primary">{currentUser.fullName}</p>
                    <p className="text-[11px] text-text-tertiary">{currentUser.email || currentUser.phoneNumber}</p>
                    <div className="mt-1">{getRoleBadge()}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1 pt-2">
                  <Link
                    href={`/${lang}/profile`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-text-primary hover:bg-surface-subtle"
                  >
                    <User className="w-4 h-4 text-secondary" />
                    <span>{t.profileTitle}</span>
                  </Link>

                  {currentUser.role === 'CUSTOMER' && (
                    <>
                      <Link
                        href={`/${lang}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-text-primary hover:bg-surface-subtle"
                      >
                        <ClipboardList className="w-4 h-4 text-secondary" />
                        <span>{t.myRequests}</span>
                      </Link>
                      <Link
                        href={`/${lang}/request/reparation-climatiseur`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-bold text-white bg-primary-container"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>{t.postNewRequest}</span>
                      </Link>
                    </>
                  )}

                  {currentUser.role === 'PRO' && (
                    <>
                      <Link
                        href={`/${lang}/pro`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-text-primary hover:bg-surface-subtle"
                      >
                        <Wrench className="w-4 h-4 text-secondary" />
                        <span>{t.clientLeadsBoard}</span>
                      </Link>
                      <Link
                        href={`/${lang}/pro/wallet`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-text-primary hover:bg-surface-subtle"
                      >
                        <Wallet className="w-4 h-4 text-secondary" />
                        <span>{t.walletBalance}</span>
                      </Link>
                      <Link
                        href={`/${lang}/pro/profile`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-text-primary hover:bg-surface-subtle"
                      >
                        <Settings className="w-4 h-4 text-secondary" />
                        <span>{t.servicesAndCoverage}</span>
                      </Link>
                    </>
                  )}

                  {currentUser.role === 'ADMIN' && (
                    <Link
                      href={`/${lang}/admin`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-semibold text-purple-700 hover:bg-purple-50"
                    >
                      <ShieldAlert className="w-4 h-4 text-purple-700" />
                      <span>{t.adminPanel}</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2 p-2.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 mt-2 text-left rtl:text-right"
                  >
                    <LogOut className="w-4 h-4 text-red-600" />
                    <span>{t.logout}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/${lang}/auth/login`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-xl border border-border-strong text-text-primary text-xs font-bold text-center hover:bg-surface-subtle flex items-center justify-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5 text-text-secondary" />
                    <span>{t.login}</span>
                  </Link>
                  <Link
                    href={`/${lang}/auth/register`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-xl bg-primary-container text-white text-xs font-bold text-center hover:bg-brand-emerald flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{t.signup}</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Mobile Language Switcher Row */}
            <div className="pt-3 mt-2 border-t border-border-subtle flex items-center justify-between text-xs">
              <span className="font-semibold text-text-tertiary">{t.preferredLanguage}:</span>
              <div className="flex items-center gap-1 bg-surface-subtle p-1 rounded-xl border border-border-subtle">
                <button
                  type="button"
                  onClick={() => switchLanguage('ar')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    lang === 'ar' ? 'bg-primary-container text-white' : 'text-text-secondary'
                  }`}
                >
                  عربي
                </button>
                <button
                  type="button"
                  onClick={() => switchLanguage('fr')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    lang === 'fr' ? 'bg-primary-container text-white' : 'text-text-secondary'
                  }`}
                >
                  FR
                </button>
                <button
                  type="button"
                  onClick={() => switchLanguage('en')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    lang === 'en' ? 'bg-primary-container text-white' : 'text-text-secondary'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        lang={lang}
        onSuccess={(u) => {
          setCurrentUser(u);
          window.dispatchEvent(new Event('auth-change'));
        }}
      />
    </>
  );
}
