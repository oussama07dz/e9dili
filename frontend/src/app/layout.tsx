import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { resolveLanguage, isRtlLang } from '@/lib/translations';
import './globals.css';

export const metadata: Metadata = {
  title: 'Eqdili (اقضيلي) — Artisans et services à domicile en Algérie',
  description:
    'Plateforme algérienne pour trouver rapidement des artisans vérifiés : plomberie, électricité, climatisation et dépannage électroménager.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0B3B48',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerList = await headers();
  const lang = resolveLanguage(headerList.get('x-eqdili-lang'));
  const dir = isRtlLang(lang) ? 'rtl' : 'ltr';

  return (
    <html lang={lang} dir={dir}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- Google Fonts & Material Symbols Outlined (not exported by next/font/google) */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Arabic:wght@400;500;600;700&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface text-on-surface antialiased selection:bg-primary-container selection:text-white">
        {children}
      </body>
    </html>
  );
}
