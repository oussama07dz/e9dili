import React from 'react';
import Link from 'next/link';
import { translations, Language } from '@/lib/translations';
import { ShieldCheck, MapPin, CheckCircle } from 'lucide-react';

export default function Footer({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.ar;

  return (
    <footer className="w-full bg-surface-warm border-t border-border-subtle pt-16 pb-12 mt-20 text-text-primary">
      <div className="max-w-[1280px] mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-border-subtle">
          {/* Brand Info */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary-container text-white flex items-center justify-center font-black text-lg">
                اق
              </div>
              <span className="font-extrabold text-xl text-primary tracking-tight">
                {t.brand}
              </span>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed">
              {t.footerAboutText}
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-secondary">
              <ShieldCheck className="w-4 h-4 text-secondary shrink-0" />
              <span>{t.footerSecuritySeal}</span>
            </div>
          </div>

          {/* Customers */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider">
              {t.footerForClients}
            </h3>
            <div className="flex flex-col gap-2 text-sm text-text-secondary">
              <Link href={`/${lang}/request/reparation-climatiseur`} className="hover:text-primary transition-colors">
                {t.catHvac}
              </Link>
              <Link href={`/${lang}/request/reparation-fuite-eau`} className="hover:text-primary transition-colors">
                {t.catPlumbing}
              </Link>
              <Link href={`/${lang}/request/panne-electrique-urgence`} className="hover:text-primary transition-colors">
                {t.catElectrical}
              </Link>
              <Link href={`/${lang}/request/depannage-machine-a-laver`} className="hover:text-primary transition-colors">
                {t.catAppliance}
              </Link>
            </div>
          </div>

          {/* Pros */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider">
              {t.footerForPros}
            </h3>
            <div className="flex flex-col gap-2 text-sm text-text-secondary">
              <Link href={`/${lang}/pro`} className="hover:text-primary transition-colors">
                {t.proPortal}
              </Link>
              <Link href={`/${lang}/pro/wallet`} className="hover:text-primary transition-colors">
                {t.walletBalance}
              </Link>
              <span className="text-xs text-text-tertiary">
                {t.footerZeroComm}
              </span>
              <span className="text-xs text-text-tertiary">
                {t.footerKycVerified}
              </span>
            </div>
          </div>

          {/* Geographical Coverage - Biskra Pilot */}
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-secondary shrink-0" />
              <span>{t.footerBiskraCoverage}</span>
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              {t.footerBiskraCommunesList}
            </p>
            <div className="mt-2 p-2.5 rounded-xl bg-surface-canvas border border-border-subtle flex items-center gap-2 text-xs text-text-secondary">
              <CheckCircle className="w-4 h-4 text-secondary shrink-0" />
              <span>{t.footerNationalExpansion}</span>
            </div>
          </div>
        </div>

        {/* Bottom copyright row */}
        <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-text-secondary">
          <p>{t.footerRights}</p>
          <div className="flex items-center gap-6">
            <span className="hover:text-primary cursor-pointer">{t.footerTerms}</span>
            <span className="hover:text-primary cursor-pointer">
              {t.footerPrivacy}
            </span>
            <span className="hover:text-primary cursor-pointer">
              {t.footerSupport}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
