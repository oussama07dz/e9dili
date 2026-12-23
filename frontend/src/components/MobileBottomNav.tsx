'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Language } from '@/lib/translations';
import { useChatUnreadCount } from '@/hooks/useChatUnreadCount';

export default function MobileBottomNav({
  lang,
  activeTab,
}: {
  lang: Language;
  activeTab?: 'home' | 'requests' | 'messages' | 'account';
}) {
  const pathname = usePathname();
  const [userRole, setUserRole] = useState<string | null>(null);
  const unreadChatCount = useChatUnreadCount(userRole === 'PRO' || userRole === 'CUSTOMER');

  useEffect(() => {
    const sync = () => {
      try {
        const token = localStorage.getItem('eqdili_token');
        const u = localStorage.getItem('eqdili_user');
        setUserRole(token && u ? JSON.parse(u)?.role || null : null);
      } catch {
        setUserRole(null);
      }
    };
    sync();
    window.addEventListener('auth-change', sync);
    return () => window.removeEventListener('auth-change', sync);
  }, []);

  const currentTab =
    activeTab ||
    (pathname?.includes('/profile')
      ? 'account'
      : pathname?.includes('/chat')
      ? 'messages'
      : pathname?.includes('/request') || pathname?.endsWith('/pro')
      ? 'requests'
      : 'home');

  const labels = {
    home: lang === 'ar' ? 'الرئيسية' : lang === 'fr' ? 'Accueil' : 'Home',
    requests: lang === 'ar' ? 'طلباتي' : lang === 'fr' ? 'Demandes' : 'Requests',
    messages: lang === 'ar' ? 'الرسائل' : lang === 'fr' ? 'Messages' : 'Messages',
    account: lang === 'ar' ? 'حسابي' : lang === 'fr' ? 'Compte' : 'Account',
  };

  const requestsHref =
    userRole === 'PRO'
      ? `/${lang}/pro`
      : userRole === 'ADMIN'
      ? `/${lang}/admin`
      : userRole === 'CUSTOMER'
      ? `/${lang}/profile#requests`
      : `/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/profile#requests`)}`;

  const accountHref = userRole ? `/${lang}/profile` : `/${lang}/auth/login`;
  const messagesHref =
    userRole === 'PRO' || userRole === 'CUSTOMER'
      ? `/${lang}/chat`
      : userRole === 'ADMIN'
      ? `/${lang}/admin`
      : `/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/chat`)}`;

  const items = [
    { key: 'home', href: `/${lang}`, icon: 'home', label: labels.home },
    { key: 'requests', href: requestsHref, icon: 'assignment', label: labels.requests },
    { key: 'messages', href: messagesHref, icon: 'chat_bubble', label: labels.messages },
    { key: 'account', href: accountHref, icon: 'person', label: labels.account },
  ] as const;

  return (
    <nav
      aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Navigation'}
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex justify-around items-center px-2 py-1.5 bg-surface-container-lowest/95 backdrop-blur-md shadow-[0_-4px_16px_rgba(11,59,72,0.08)] border-t border-border-subtle"
    >
      {items.map((item) => {
        const isActive = currentTab === item.key;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center rounded-xl px-4 py-1.5 min-h-[48px] min-w-[64px] transition-all duration-200 active:scale-[0.98] ${
              isActive
                ? 'bg-secondary-container text-on-secondary-container font-bold'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
            }`}
          >
            <span className="relative">
              <span
                className="material-symbols-outlined text-[22px]"
                style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {item.icon}
              </span>
              {item.key === 'messages' && unreadChatCount > 0 && (
                <span className="absolute -top-1 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-primary-container text-on-primary text-[9px] font-bold flex items-center justify-center">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </span>
            <span className="text-[11px] font-semibold mt-0.5">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
