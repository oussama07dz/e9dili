'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { translations, Language, formatWilayaName } from '@/lib/translations';
import { fetchWilayas } from '@/lib/api';
import { EqdiliMark } from './EqdiliMark';

export default function Footer({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.ar;
  const pathname = usePathname();
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [wilayaLocationLabel, setWilayaLocationLabel] = useState<string>(
    lang === 'ar' ? 'الجزائر' : lang === 'fr' ? 'Algérie' : 'Algeria'
  );
  const [activeModal, setActiveModal] = useState<'privacy' | 'support' | null>(null);
  const closeLabel = lang === 'ar' ? 'إغلاق' : lang === 'fr' ? 'Fermer' : 'Close';

  const segments = (pathname || '').split('/').filter(Boolean);
  const subRoute = segments.slice(1).join('/');

  const isHiddenRoute =
    subRoute === 'pro' ||
    subRoute.startsWith('pro/') ||
    subRoute === 'admin' ||
    subRoute.startsWith('admin/') ||
    subRoute === 'request' ||
    subRoute.startsWith('request/') ||
    subRoute === 'chat' ||
    subRoute.startsWith('chat/');

  useEffect(() => {
    const syncAuth = () => {
      try {
        setIsSignedIn(Boolean(localStorage.getItem('eqdili_token')));
      } catch {
        setIsSignedIn(false);
      }
    };
    syncAuth();
    window.addEventListener('auth-change', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('auth-change', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  useEffect(() => {
    if (isHiddenRoute) return;
    fetchWilayas(true)
      .then((list) => {
        if (!Array.isArray(list) || list.length === 0) return;
        if (list.length === 1) {
          const wName = formatWilayaName(list[0], lang);
          setWilayaLocationLabel(
            lang === 'ar' ? `${wName}، الجزائر` : lang === 'fr' ? `${wName}, Algérie` : `${wName}, Algeria`
          );
        } else {
          setWilayaLocationLabel(
            lang === 'ar'
              ? `الجزائر (${list.length} ولايات متاحة)`
              : lang === 'fr'
              ? `Algérie (${list.length} wilayas actives)`
              : `Algeria (${list.length} active wilayas)`
          );
        }
      })
      .catch(() => {});
  }, [isHiddenRoute, lang]);

  // Hide global footer on Pro/Admin workspaces and focused mobile/chat/request wizard routes
  if (isHiddenRoute) {
    return null;
  }

  return (
    <>
      {/* Desktop Footer */}
      <footer className="hidden md:block w-full bg-white border-t border-sandBorder py-8 text-inkPrimary">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <EqdiliMark className="w-7 h-7" />
            <span className="text-sm font-semibold text-inkPrimary">
              {lang === 'ar' ? `اقضيلي (Eqdili) — ${wilayaLocationLabel}` : `Eqdili — ${wilayaLocationLabel}`}
            </span>
          </div>

          <nav
            aria-label={lang === 'ar' ? 'روابط التذييل' : lang === 'fr' ? 'Navigation pied de page' : 'Footer navigation'}
            className="flex flex-wrap items-center justify-center gap-6 text-sm text-inkSecondary"
          >
            {!isSignedIn && (
              <>
                <Link href={`/${lang}#services`} className="hover:text-tealPalm transition-colors py-1">
                  {lang === 'ar' ? 'الخدمات' : lang === 'fr' ? 'Services' : 'Services'}
                </Link>
                <Link href={`/${lang}#how-it-works`} className="hover:text-tealPalm transition-colors py-1">
                  {lang === 'ar' ? 'كيف تعمل' : lang === 'fr' ? 'Comment ça marche' : 'How it works'}
                </Link>
                <Link href={`/${lang}/auth/register/pro`} className="hover:text-tealPalm transition-colors py-1">
                  {lang === 'ar' ? 'للحرفيين' : lang === 'fr' ? 'Pour les artisans' : 'For Artisans'}
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setActiveModal('privacy')}
              className="hover:text-tealPalm transition-colors py-1 cursor-pointer"
            >
              {t.footerPrivacy}
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('support')}
              className="hover:text-tealPalm transition-colors py-1 cursor-pointer"
            >
              {t.footerSupport}
            </button>
          </nav>
        </div>
      </footer>

      {/* Compact Mobile Utility Footer (padded clear of MobileBottomNav) */}
      <footer className="md:hidden w-full bg-white border-t border-sandBorder pt-5 pb-24 px-4 text-inkPrimary">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center gap-2">
            <EqdiliMark className="w-6 h-6" />
            <span className="text-xs font-semibold text-inkPrimary">
              {lang === 'ar' ? `اقضيلي — ${wilayaLocationLabel}` : `Eqdili — ${wilayaLocationLabel}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-inkSecondary">
            {!isSignedIn && (
              <>
                <Link href={`/${lang}/auth/login`} className="hover:text-tealPalm py-1 font-semibold text-tealPalm">
                  {t.login}
                </Link>
                <Link href={`/${lang}/auth/register/pro`} className="hover:text-tealPalm py-1">
                  {lang === 'ar' ? 'للحرفيين' : lang === 'fr' ? 'Pour les artisans' : 'For Artisans'}
                </Link>
              </>
            )}
            <button type="button" onClick={() => setActiveModal('privacy')} className="hover:text-tealPalm py-1 cursor-pointer">
              {t.footerPrivacy}
            </button>
            <button type="button" onClick={() => setActiveModal('support')} className="hover:text-tealPalm py-1 cursor-pointer">
              {t.footerSupport}
            </button>
          </div>
        </div>
      </footer>

      {/* Accessible Info Modal for Privacy & Support */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="max-w-md w-full bg-surface-container-lowest rounded-2xl border border-border-subtle p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-primary">
                {activeModal === 'privacy'
                  ? t.footerPrivacy
                  : t.footerSupport}
              </h2>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label={closeLabel}
                className="w-9 h-9 rounded-lg hover:bg-surface-subtle flex items-center justify-center text-text-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {activeModal === 'privacy' ? (
              <div className="text-sm text-text-secondary space-y-2.5 leading-relaxed">
                <p>
                  {lang === 'ar'
                    ? 'في اقضيلي، يبقى رقم هاتفك وعنوانك الدقيق مخفيين تماماً عن الحرفيين حتى تقبل أحد عروض الأسعار رسمياً.'
                    : lang === 'fr'
                    ? 'Sur Eqdili, votre numéro de téléphone et votre adresse exacte restent strictement masqués tant que vous n’avez pas accepté un devis.'
                    : 'On Eqdili, your phone number and exact address remain strictly hidden from artisans until you explicitly accept a quote.'}
                </p>
                <p>
                  {lang === 'ar'
                    ? 'نعتمد التحقق من الهوية بالبطاقة البيومترية لجميع الحرفيين، ولا نشارك بياناتك مع أي طرف ثالث.'
                    : lang === 'fr'
                    ? 'Tous nos artisans sont vérifiés par carte d’identité biométrique et vos données ne sont jamais revendues.'
                    : 'All artisans undergo biometric ID verification and your personal contact data is never sold to third parties.'}
                </p>
              </div>
            ) : (
              <div className="text-sm text-text-secondary space-y-2.5 leading-relaxed">
                <p>
                  {lang === 'ar'
                    ? 'هل تحتاج إلى مساعدة في طلب حالي، شحن رصيد، أو توثيق حسابك المهني؟ تواصل مع فريق الدعم:'
                    : lang === 'fr'
                    ? 'Besoin d’aide pour une demande, un rechargement ou votre dossier KYC ? Contactez notre équipe :'
                    : 'Need assistance with a request, wallet top-up, or KYC verification? Reach our support team:'}
                </p>
                <div className="p-3.5 rounded-xl bg-surface-subtle border border-border-subtle space-y-1.5 text-xs sm:text-sm font-medium text-primary">
                  <p dir="ltr">Email: support@eqdili.dz</p>
                  <p dir="ltr">
                    {lang === 'ar'
                      ? 'ساعات العمل: السبت - الخميس (08:00 - 20:00)'
                      : lang === 'fr'
                      ? 'Horaires : Sam - Jeu (08h00 - 20h00)'
                      : 'Hours: Sat - Thu (08:00 - 20:00 CET)'}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="w-full min-h-[44px] rounded-xl bg-primary-container text-on-primary font-semibold text-sm hover:bg-brand-emerald transition-colors cursor-pointer"
            >
              {closeLabel}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
