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
    <div dir="ltr" data-lang={lang} className={`min-h-screen flex flex-col ${lang === 'ar' ? 'font-cairo' : 'font-inter'}`}>
      <Header lang={lang} />
      <div className="flex-1 pt-16">
        {children}
      </div>
      <Footer lang={lang} />
    </div>
  );
}
