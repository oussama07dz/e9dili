import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'اقضيلي (Eqdili) — خدمات منزلية وحرفيون موثوقون في بسكرة والجزائر',
  description: 'المنصة الأولى لربط العائلات مع أفضل الحرفيين المعتمدين في ولاية بسكرة — تصليح مكيفات، سباكة، كهرباء وتصليح كهرومنـزلي.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0B3B48',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Inter:wght@400;500;600;700;800&family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface-canvas text-text-primary antialiased selection:bg-secondary-fixed selection:text-primary">
        {children}
      </body>
    </html>
  );
}
