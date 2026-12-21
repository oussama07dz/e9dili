import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import HtmlLangSync from '@/components/HtmlLangSync';

const SUPPORTED_LANGS = new Set<string>(['ar', 'fr', 'en']);

const LANG_METADATA: Record<Language, { title: string; description: string }> = {
  ar: {
    title: 'اقضيلي (Eqdili) — خدمات منزلية وحرفيون موثوقون في الجزائر',
    description:
      'المنصة الأولى لربط العائلات مع أفضل الحرفيين المعتمدين في منطقتك — تصليح مكيفات، ترصيص، كهرباء وتصليح كهرومنزلي.',
  },
  fr: {
    title: 'Eqdili — Artisans vérifiés et dépannage à domicile en Algérie',
    description:
      'Comparez rapidement des devis d’artisans locaux vérifiés : plomberie, électricité, climatisation et réparation électroménager.',
  },
  en: {
    title: 'Eqdili — Trusted Local Artisans & Home Repairs in Algeria',
    description:
      'Compare transparent quotes from verified local artisans near you for plumbing, electrical, HVAC cooling, and appliance repairs.',
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang: rawLang } = await params;
  const lang: Language = resolveLanguage(rawLang);
  return {
    title: LANG_METADATA[lang].title,
    description: LANG_METADATA[lang].description,
  };
}

export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang: rawLang } = await params;
  if (!SUPPORTED_LANGS.has(rawLang)) {
    notFound();
  }
  const lang: Language = resolveLanguage(rawLang);
  const isRtl = isRtlLang(lang);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      lang={lang}
      data-lang={lang}
      className={`min-h-screen flex flex-col bg-surface text-on-surface ${
        lang === 'ar' ? 'font-arabic' : 'font-inter'
      }`}
    >
      <HtmlLangSync lang={lang} />
      <Header lang={lang} />
      <div className="flex-1 flex flex-col">
        {children}
      </div>
      <Footer lang={lang} />
    </div>
  );
}
