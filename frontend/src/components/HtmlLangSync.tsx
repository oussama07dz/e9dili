'use client';

import { useEffect } from 'react';
import { Language, isRtlLang } from '@/lib/translations';

export default function HtmlLangSync({ lang }: { lang: Language }) {
  useEffect(() => {
    const dir = isRtlLang(lang) ? 'rtl' : 'ltr';
    if (document.documentElement.lang !== lang) {
      document.documentElement.lang = lang;
    }
    if (document.documentElement.dir !== dir) {
      document.documentElement.dir = dir;
    }
  }, [lang]);

  return null;
}
