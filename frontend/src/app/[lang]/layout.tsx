import React from 'react';
import { Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang: rawLang } = await params;
  const lang: Language = resolveLanguage(rawLang);
  const isRtl = isRtlLang(lang);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-lang={lang}
      className={`min-h-screen flex flex-col bg-surface text-on-surface ${
        lang === 'ar' ? 'font-arabic' : 'font-inter'
      }`}
    >
      <Header lang={lang} />
      <div className="flex-1 flex flex-col">
        {children}
      </div>
      <Footer lang={lang} />
    </div>
  );
}
