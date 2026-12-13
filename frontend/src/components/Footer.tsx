'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { translations, Language } from '@/lib/translations';
import { EqdiliMark } from './EqdiliMark';

export default function Footer({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.ar;
  const pathname = usePathname();

  const segments = (pathname || '').split('/').filter(Boolean);
  const subRoute = segments.slice(1).join('/');

  // Hide global footer on Pro/Admin workspaces and focused mobile/chat/request wizard routes
  if (
    subRoute === 'pro' ||
    subRoute.startsWith('pro/') ||
    subRoute === 'admin' ||
    subRoute.startsWith('admin/') ||
    subRoute.startsWith('request/') ||
    subRoute.startsWith('chat/')
  ) {
    return null;
  }

  return (
    <footer className="hidden md:block w-full bg-white border-t border-sandBorder py-8 text-inkPrimary">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <EqdiliMark className="w-7 h-7" />
          <span className="text-sm font-semibold text-inkPrimary">
            {lang === 'ar'
              ? 'اقضيلي (Eqdili) — بسكرة، الجزائر'
              : lang === 'fr'
              ? 'Eqdili — Biskra, Algérie'
              : 'Eqdili — Biskra, Algeria'}
          </span>
        </div>

        <nav
          aria-label={lang === 'ar' ? 'روابط التذييل' : 'Footer navigation'}
          className="flex flex-wrap items-center justify-center gap-6 text-sm text-inkSecondary"
        >
          <Link href={`/${lang}#services`} className="hover:text-tealPalm transition-colors py-1">
            {lang === 'ar' ? 'الخدمات' : lang === 'fr' ? 'Services' : 'Services'}
          </Link>
          <Link href={`/${lang}#how-it-works`} className="hover:text-tealPalm transition-colors py-1">
            {lang === 'ar' ? 'كيف تعمل' : lang === 'fr' ? 'Comment ça marche' : 'How it works'}
          </Link>
          <Link href={`/${lang}/auth/register/pro`} className="hover:text-tealPalm transition-colors py-1">
            {lang === 'ar' ? 'للحرفيين' : lang === 'fr' ? 'Pour les artisans' : 'For Artisans'}
          </Link>
          <span className="hover:text-tealPalm transition-colors py-1 cursor-pointer">
            {t.footerPrivacy}
          </span>
          <span className="hover:text-tealPalm transition-colors py-1 cursor-pointer">
            {t.footerSupport}
          </span>
        </nav>
      </div>
    </footer>
  );
}
