'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  isRtlLang,
  formatServiceName,
  formatCategoryName,
  formatCommuneName,
  formatWilayaName,
  formatStatus,
  formatUrgency,
} from '@/lib/translations';
import {
  fetchCategories,
  fetchCommunes,
  fetchWilayas,
  fetchCustomerRequests,
  fetchCurrentUser,
  setAuthSession,
  clearAuthSession,
} from '@/lib/api';
import {
  CatalogCategory,
  FALLBACK_CATEGORIES,
  getCategoryMaterialIcon,
} from '@/lib/catalog';
import type {
  AuthUser,
  CommuneSummary,
  ServiceRequestItem,
  WilayaSummary,
} from '@/lib/types';
import MobileBottomNav from '@/components/MobileBottomNav';
import { useChatUnreadCount } from '@/hooks/useChatUnreadCount';

function pickDefaultCommune(list: CommuneSummary[], wilaya?: WilayaSummary | null): string {
  if (!Array.isArray(list) || list.length === 0) return '';
  if (wilaya) {
    const wFr = String(wilaya.nameFr || '').trim().toLowerCase();
    const wAr = String(wilaya.nameAr || '').trim();
    const center = list.find(
      (c) =>
        (wFr && String(c.nameFr || '').trim().toLowerCase() === wFr) ||
        (wAr && String(c.nameAr || '').trim() === wAr)
    );
    if (center) return String(center.id);
  }
  return String(list[0].id);
}

// --- CUSTOMER DASHBOARD (Rendered when signed in as CUSTOMER) ---
function CustomerDashboard({ lang, currentUser, notice }: { lang: Language; currentUser: AuthUser; notice?: string | null }) {
  const router = useRouter();
  const t = translations[lang] || translations.ar;
  const unreadChatCount = useChatUnreadCount(true);
  const [requests, setRequests] = useState<ServiceRequestItem[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>(FALLBACK_CATEGORIES);
  const [communes, setCommunes] = useState<CommuneSummary[]>([]);
  const [selectedCommune, setSelectedCommune] = useState<string>('');
  const [activeWilayaName, setActiveWilayaName] = useState<string>(
    lang === 'ar' ? 'الجزائر' : lang === 'fr' ? 'Algérie' : 'Algeria'
  );
  const [problemText, setProblemText] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        if (Array.isArray(cats) && cats.length > 0) {
          setCategories(cats);
        }
      })
      .catch(() => {});

    fetchWilayas(true)
      .then(async (wList) => {
        const firstWilaya = Array.isArray(wList) && wList.length > 0 ? wList[0] : null;
        if (!firstWilaya) return;
        setActiveWilayaName(formatWilayaName(firstWilaya, lang));
        const cList = await fetchCommunes(firstWilaya.code).catch(() => []);
        const activeCommunes = Array.isArray(cList)
          ? (cList as CommuneSummary[]).filter((commune) => commune.isActive !== false)
          : [];
        if (activeCommunes.length > 0) {
          setCommunes(activeCommunes);
          setSelectedCommune(pickDefaultCommune(activeCommunes, firstWilaya));
        }
      })
      .catch(() => {});

    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      queueMicrotask(() => setLoading(false));
      return;
    }

    fetchCustomerRequests(token)
      .then((data) => {
        if (Array.isArray(data)) {
          setRequests(data);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lang]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (selectedCommune) params.set('communeId', selectedCommune);
    if (problemText.trim()) params.set('problem', problemText.trim());
    const qs = params.toString();
    router.push(`/${lang}/request${qs ? `?${qs}` : ''}`);
  };

  const openRequests = requests.filter((r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED');
  const completedRequests = requests.filter((r) => r.status === 'COMPLETED' || r.status === 'CANCELLED');

  const shortcuts = categories.map((cat) => ({
    categorySlug: cat.slug,
    icon: getCategoryMaterialIcon(cat.iconName || cat.slug),
    title: formatCategoryName(cat, lang),
  }));

  const firstName = (currentUser?.fullName || '').split(' ')[0] || (lang === 'ar' ? 'أمين' : 'Client');

  return (
    <div className="min-h-screen bg-surface pb-24 md:pb-12">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 md:pt-10 space-y-6 md:space-y-8">
        {notice === 'unauthorized' && (
          <div className="bg-amber-bg/70 border border-amber-star/40 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-on-tertiary-fixed">
            <span className="material-symbols-outlined text-[20px] shrink-0">lock</span>
            <span>
              {lang === 'ar'
                ? 'ليست لديك صلاحية الوصول إلى تلك الصفحة.'
                : lang === 'fr'
                ? 'Vous n’avez pas l’autorisation d’accéder à cette page.'
                : 'You do not have permission to access that page.'}
            </span>
          </div>
        )}

        {/* Welcome & Primary Action */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest rounded-2xl p-5 sm:p-7 border border-border-subtle elevation-1">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-primary">
              {lang === 'ar' ? `مرحباً، ${firstName}` : lang === 'fr' ? `Bonjour, ${firstName}` : `Welcome, ${firstName}`}
            </h1>
            <p className="text-sm sm:text-base text-text-secondary mt-1">
              {lang === 'ar'
                ? 'تابع طلباتك وعروض الأسعار أو أضف طلباً جديداً'
                : lang === 'fr'
                ? 'Suivez vos demandes et devis ou créez une nouvelle intervention'
                : 'Track your repair requests and quotes or submit a new one'}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Link
              href={`/${lang}/chat`}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-border-strong bg-surface-canvas hover:bg-surface-subtle text-primary font-semibold text-sm flex items-center gap-1.5 transition-all"
            >
              <span className="material-symbols-outlined text-[18px] text-secondary">chat</span>
              <span>{t.messagesNav}</span>
              {unreadChatCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </Link>
            <Link
              href={`/${lang}/request`}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
            >
              <span className="material-symbols-outlined text-[20px]">add</span>
              <span>{lang === 'ar' ? 'طلب خدمة' : t.postNewRequest}</span>
            </Link>
            <Link
              href={`/${lang}/profile`}
              className="hidden sm:inline-flex min-h-[46px] px-4 py-2.5 rounded-xl border border-border-strong bg-surface-canvas hover:bg-surface-subtle text-primary font-semibold text-sm items-center gap-1.5 transition-all"
            >
              <span className="material-symbols-outlined text-[18px]">person</span>
              <span>{t.profileTitle}</span>
            </Link>
          </div>
        </section>

        {/* Privacy Reminder */}
        <section className="bg-surface-tint-teal rounded-xl px-4 py-3.5 border border-secondary/15 flex items-start gap-3">
          <span className="material-symbols-outlined text-secondary text-[20px] mt-0.5 shrink-0">
            shield_lock
          </span>
          <p className="text-sm text-on-secondary-fixed-variant leading-relaxed">
            {lang === 'ar'
              ? 'رقم هاتفك يبقى مخفياً تماماً حتى تقبل عرض أحد الحرفيين.'
              : lang === 'fr'
              ? 'Votre numéro de téléphone reste masqué jusqu’à ce que vous acceptiez un devis.'
              : 'Your phone number remains strictly hidden until you accept an artisan quote.'}
          </p>
        </section>

        {/* Quick Search Bar */}
        <section className="bg-surface-container-lowest rounded-2xl p-4 sm:p-5 border border-border-subtle elevation-1 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-primary">
              {lang === 'ar'
                ? 'ابحث عن خدمة أو حرفي قريب منك'
                : lang === 'fr'
                ? 'Rechercher un service ou un artisan'
                : 'Search for a service or local pro'}
            </h2>
            <span className="text-xs font-medium text-text-secondary">{activeWilayaName}</span>
          </div>
          <form onSubmit={handleQuickSearch} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6">
              <label className="sr-only" htmlFor="customer-search-input">
                {lang === 'ar'
                  ? 'أوصف المشكل أو الخدمة المطلوبة'
                  : lang === 'fr'
                  ? 'Décrivez votre problème ou service'
                  : 'Describe your problem or service'}
              </label>
              <input
                id="customer-search-input"
                type="text"
                value={problemText}
                onChange={(e) => setProblemText(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'مثال: تسرب مياه، عطب كهربائي، تصليح مكيف...'
                    : lang === 'fr'
                    ? 'Ex: fuite d’eau, panne électrique, clim...'
                    : 'e.g. water leak, electrical fault, AC repair...'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface-canvas border border-border-strong text-sm text-on-surface placeholder:text-text-tertiary focus:border-primary-container focus:ring-1 focus:ring-primary-container outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="sr-only" htmlFor="customer-commune-select">
                {lang === 'ar'
                  ? 'اختر البلدية'
                  : lang === 'fr'
                  ? 'Sélectionnez la commune'
                  : 'Select Commune'}
              </label>
              <select
                id="customer-commune-select"
                value={selectedCommune}
                onChange={(e) => setSelectedCommune(e.target.value)}
                className="w-full min-h-[44px] ps-3.5 pe-10 rounded-xl bg-surface-canvas border border-border-strong text-sm text-on-surface focus:border-primary-container focus:ring-1 focus:ring-primary-container cursor-pointer outline-none"
              >
                {communes.length === 0 ? (
                  <option value="">
                    {lang === 'ar' ? 'البلدية' : lang === 'fr' ? 'Commune' : 'Commune'}
                  </option>
                ) : (
                  communes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCommuneName(c, lang)}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full min-h-[44px] px-4 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">search</span>
                <span>{lang === 'ar' ? 'اطلب الخدمة' : lang === 'fr' ? 'Demander' : 'Request'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Quick Service Shortcuts */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-primary">
            {lang === 'ar' ? 'خدمات سريعة' : t.quickServices}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {shortcuts.map((s) => (
              <Link
                key={s.categorySlug}
                href={`/${lang}/request?category=${encodeURIComponent(s.categorySlug)}${selectedCommune ? `&communeId=${selectedCommune}` : ''}`}
                className="min-w-0 min-h-[56px] bg-surface-container-lowest border border-border-subtle rounded-xl px-3.5 py-3 flex items-center gap-2.5 hover:border-primary-container hover:bg-surface-tint-teal transition-all"
              >
                <span className="material-symbols-outlined text-[22px] text-secondary shrink-0">{s.icon}</span>
                <span className="text-xs sm:text-sm font-semibold text-on-surface leading-snug">{s.title}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Open Requests */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-primary">
              {lang === 'ar' ? 'الطلبات المفتوحة' : t.activeRequests}
            </h2>
            <span className="bg-secondary-container text-on-secondary-container px-3 py-1 rounded-full text-xs font-bold">
              {openRequests.length} {lang === 'ar' ? 'نشطة' : lang === 'fr' ? 'actives' : 'active'}
            </span>
          </div>

          {loading ? (
            <div className="p-10 text-center bg-surface-container-lowest rounded-2xl border border-border-subtle">
              <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm text-text-secondary">{t.loading}</p>
            </div>
          ) : openRequests.length === 0 ? (
            <div className="bg-surface-warm rounded-2xl p-6 sm:p-8 border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">tips_and_updates</span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-primary">
                    {lang === 'ar' ? 'كيف تبدأ أول طلب إصلاح؟' : t.noRequestsYet}
                  </h3>
                  <p className="text-sm text-text-secondary mt-1 max-w-xl leading-relaxed">
                    {lang === 'ar'
                      ? 'صف المشكلة وحدد بلديتك في أقل من دقيقة، وستصلك عروض أسعار من حرفيين موثوقين دون كشف رقمك.'
                      : t.noRequestsSub}
                  </p>
                </div>
              </div>
              <Link
                href={`/${lang}/request`}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold whitespace-nowrap transition-all"
              >
                {t.postNewRequest}
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {openRequests.map((req) => {
                const quotesCount = req.quotes?.length || 0;
                const acceptedQuote = req.quotes?.find((q) => q.status === 'ACCEPTED');

                return (
                  <article
                    key={req.id}
                    className="bg-surface-container-lowest rounded-xl p-5 border border-border-subtle elevation-1 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-text-primary">
                            {formatServiceName(req.service, lang)}
                          </h3>
                          <div className="flex items-center gap-1 text-text-secondary text-sm mt-1">
                            <span className="material-symbols-outlined text-[16px] text-secondary">
                              location_on
                            </span>
                            <span>
                              {formatCommuneName(req.commune, lang)}
                              {req.addressNotes ? ` • ${req.addressNotes}` : ''}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
                            req.urgency === 'EMERGENCY'
                              ? 'bg-amber-bg text-on-tertiary-fixed-variant'
                              : 'bg-surface-subtle text-on-surface-variant'
                          }`}
                        >
                          {formatUrgency(req.urgency, lang)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 pt-1">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            acceptedQuote
                              ? 'bg-primary-fixed text-on-primary-fixed-variant'
                              : 'bg-secondary-container text-on-secondary-container'
                          }`}
                        >
                          {formatStatus(req.status, lang)}
                        </span>
                        <span className="text-xs font-semibold text-primary-container">
                          {acceptedQuote
                            ? t.chosenQuote
                            : quotesCount > 0
                            ? `${quotesCount} ${lang === 'ar' ? 'عروض أسعار' : lang === 'fr' ? 'devis' : 'quotes'}`
                            : t.waitingForQuotes}
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/${lang}/request/track/${req.id}`}
                      className={`w-full min-h-[44px] rounded-lg font-semibold text-sm flex items-center justify-center transition-all ${
                        acceptedQuote
                          ? 'border-[1.5px] border-primary-container text-primary-container hover:bg-surface-tint-teal'
                          : 'bg-primary-container text-on-primary hover:bg-brand-emerald'
                      }`}
                    >
                      {acceptedQuote
                        ? lang === 'ar' ? 'متابعة التصليح' : t.viewQuotesAndTrack
                        : quotesCount > 0
                        ? lang === 'ar' ? 'عرض العروض' : t.viewQuotesAndTrack
                        : t.viewQuotesAndTrack}
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Completed Requests */}
        {completedRequests.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-text-secondary">
              {lang === 'ar' ? 'الطلبات المكتملة' : lang === 'fr' ? 'Demandes terminées' : 'Completed Requests'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {completedRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-surface-container-low rounded-xl px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="bg-surface-container-highest text-on-surface-variant px-2 py-0.5 rounded-md text-xs font-semibold">
                        {formatStatus(req.status, lang)}
                      </span>
                      <span className="text-sm font-bold text-text-primary">
                        {formatServiceName(req.service, lang)}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5">
                      {formatCommuneName(req.commune, lang)}
                    </p>
                  </div>
                  <Link
                    href={`/${lang}/request/track/${req.id}`}
                    className="min-h-[40px] px-3 text-secondary text-xs font-semibold hover:underline flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{lang === 'ar' ? 'التفاصيل' : lang === 'fr' ? 'Détails' : 'Details'}</span>
                    <span className="material-symbols-outlined text-[16px]">
                      {isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <MobileBottomNav lang={lang} activeTab="home" />
    </div>
  );
}

// --- PUBLIC MARKETING LANDING PAGE (Stitch Desktop 01 + Mobile 02) ---
function PublicLandingPage({ lang }: { lang: Language }) {
  const router = useRouter();
  const [communes, setCommunes] = useState<CommuneSummary[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>(FALLBACK_CATEGORIES);
  const [selectedCommune, setSelectedCommune] = useState<string>('');
  const [activeWilayaName, setActiveWilayaName] = useState<string>(
    lang === 'ar' ? 'ولايتك' : lang === 'fr' ? 'votre wilaya' : 'your area'
  );
  const [problemText, setProblemText] = useState<string>('');

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        if (Array.isArray(cats) && cats.length > 0) {
          setCategories(cats);
        }
      })
      .catch(() => {});

    fetchWilayas(true)
      .then(async (wList) => {
        const firstWilaya = Array.isArray(wList) && wList.length > 0 ? wList[0] : null;
        if (!firstWilaya) return;
        setActiveWilayaName(formatWilayaName(firstWilaya, lang));
        const cList = await fetchCommunes(firstWilaya.code).catch(() => []);
        const activeCommunes = Array.isArray(cList)
          ? (cList as CommuneSummary[]).filter((commune) => commune.isActive !== false)
          : [];
        if (activeCommunes.length > 0) {
          setCommunes(activeCommunes);
          setSelectedCommune(pickDefaultCommune(activeCommunes, firstWilaya));
        }
      })
      .catch(() => {});
  }, [lang]);

  const routeToRequestWizard = () => {
    const params = new URLSearchParams();
    if (selectedCommune) params.set('communeId', selectedCommune);
    if (problemText.trim()) params.set('problem', problemText.trim());
    const qs = params.toString();
    router.push(`/${lang}/request${qs ? `?${qs}` : ''}`);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    routeToRequestWizard();
  };

  const shortcuts = categories.map((cat) => ({
    categorySlug: cat.slug,
    icon: getCategoryMaterialIcon(cat.iconName || cat.slug),
    title: formatCategoryName(cat, lang),
  }));

  return (
    <div className="flex-1 flex flex-col bg-surfaceLight pb-24 md:pb-0">
      {/* 1. HERO SECTION */}
      <section className="bg-white border-b border-sandBorder">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Start Side: Headline + Immediate Task Form */}
            <div className="lg:col-span-7 flex flex-col items-start">
              <div className="flex items-start justify-between w-full gap-3">
                <div>
                  <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sandLight border border-sandBorder text-xs font-semibold text-tealPalm mb-5">
                    <span className="w-2 h-2 rounded-full bg-amberTrust" />
                    <span>
                      {lang === 'ar'
                        ? `خدمة محلية في ${activeWilayaName}`
                        : lang === 'fr'
                        ? `Service local — ${activeWilayaName}`
                        : `Local service in ${activeWilayaName}`}
                    </span>
                  </div>

                  <h1 className="text-[28px] sm:text-4xl lg:text-5xl font-bold text-inkPrimary leading-snug sm:leading-tight tracking-tight max-w-2xl">
                    {lang === 'ar'
                      ? 'الدار تحتاج تصليح؟ نلقاولك حرفي ثقة قريب ليك.'
                      : lang === 'fr'
                      ? 'Un souci à la maison ? Trouvez un artisan fiable près de chez vous.'
                      : 'Home repair needed? Find a trusted local pro near you.'}
                  </h1>

                  <p className="mt-3 sm:mt-4 text-base sm:text-lg text-inkSecondary max-w-xl leading-relaxed">
                    {lang === 'ar'
                      ? `قارن عروض الأسعار من حرفيين محليين موثقين في ${activeWilayaName}.`
                      : lang === 'fr'
                      ? `Comparez jusqu'à 3 devis d'artisans vérifiés dans ${activeWilayaName}.`
                      : `Compare transparent quotes from verified local artisans in ${activeWilayaName}.`}
                  </p>
                </div>

                {/* Mobile compact Biskra Map Pin Motif */}
                <div aria-hidden="true" className="md:hidden shrink-0 pt-1">
                  <svg fill="none" height="56" viewBox="0 0 56 56" width="56" xmlns="http://www.w3.org/2000/svg">
                    <rect fill="#F0F7F6" height="52" rx="14" stroke="#c1c8cb" strokeWidth="1" width="52" x="2" y="2" />
                    <path d="M14 40C18 34 22 36 27 30C31 25 36 27 42 19" stroke="#0c6b59" strokeDasharray="3 3" strokeLinecap="round" strokeWidth="1.75" />
                    <circle cx="14" cy="40" fill="#0b3b48" r="3" />
                    <path d="M42 11C38.6863 11 36 13.6863 36 17C36 21.5 42 27 42 27C42 27 48 21.5 48 17C48 13.6863 45.3137 11 42 11Z" fill="#0b3b48" />
                    <circle cx="42" cy="17" fill="#F59E0B" r="2.2" />
                  </svg>
                </div>
              </div>

              {/* Prominent, Immediate Task Form */}
              <form
                id="request-form"
                onSubmit={handleFormSubmit}
                className="w-full max-w-2xl mt-6 sm:mt-7 bg-sandLight p-3.5 sm:p-4 rounded-2xl border border-sandBorder shadow-sm"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  {/* Problem Input */}
                  <div className="sm:col-span-7">
                    <label className="sr-only" htmlFor="problem-input">
                      {lang === 'ar'
                        ? 'أوصف المشكل أو الخدمة المطلوبة'
                        : lang === 'fr'
                        ? 'Décrivez votre problème ou le service souhaité'
                        : 'Describe your problem'}
                    </label>
                    <input
                      id="problem-input"
                      type="text"
                      value={problemText}
                      onChange={(e) => setProblemText(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? 'مثال: تسرب مياه، عطب كهربائي، تصليح مكيف...'
                          : lang === 'fr'
                          ? 'Ex: fuite d’eau, panne électrique, clim...'
                          : 'e.g. water leak, electrical fault, AC repair...'
                      }
                      className="w-full min-h-[48px] px-4 rounded-xl bg-white border border-sandBorder text-sm sm:text-base text-inkPrimary placeholder:text-inkMuted focus:border-tealPalm focus:ring-1 focus:ring-tealPalm outline-none"
                    />
                  </div>

                  {/* Commune Selector */}
                  <div className="sm:col-span-5">
                    <label className="sr-only" htmlFor="commune-select">
                      {lang === 'ar'
                        ? 'اختر البلدية'
                        : lang === 'fr'
                        ? 'Sélectionnez la commune'
                        : 'Select Commune'}
                    </label>
                    <select
                      id="commune-select"
                      value={selectedCommune}
                      onChange={(e) => setSelectedCommune(e.target.value)}
                      className="w-full min-h-[48px] ps-4 pe-10 rounded-xl bg-white border border-sandBorder text-sm sm:text-base text-inkPrimary focus:border-tealPalm focus:ring-1 focus:ring-tealPalm cursor-pointer outline-none"
                    >
                      {communes.length === 0 ? (
                        <option value="">
                          {lang === 'ar' ? 'اختر البلدية' : lang === 'fr' ? 'Commune' : 'Commune'}
                        </option>
                      ) : (
                        communes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {formatCommuneName(c, lang)}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Primary CTA */}
                  <div className="sm:col-span-12">
                    <button
                      type="submit"
                      className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-tealPalm text-white text-base font-semibold hover:bg-tealPalmHover transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.99]"
                    >
                      <span>
                        {lang === 'ar'
                          ? 'اطلب عروض الأسعار'
                          : lang === 'fr'
                          ? 'Demander des devis gratuits'
                          : 'Request Free Quotes'}
                      </span>
                      <span className="material-symbols-outlined text-[20px]">
                        {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Explicit Privacy Reassurance */}
              <div className="mt-3.5 flex items-center gap-2 text-sm text-inkSecondary">
                <span className="material-symbols-outlined text-[17px] text-tealPalm shrink-0">lock</span>
                <span>
                  {lang === 'ar'
                    ? 'رقمك يبقى مخفي حتى تقبل عرض'
                    : lang === 'fr'
                    ? 'Votre numéro reste masqué jusqu’à l’acceptation d’un devis'
                    : 'Your phone number stays hidden until you accept a quote'}
                </span>
              </div>
            </div>

            {/* Opposite Side (Desktop): Restrained Inline SVG Local Neighborhood Illustration */}
            <div className="hidden lg:block lg:col-span-5">
              <div className="relative rounded-2xl bg-sandLight border border-sandBorder p-6 overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-inkSecondary">
                    {lang === 'ar'
                      ? `خريطة الحرفيين القريبين — ${activeWilayaName}`
                      : lang === 'fr'
                      ? `Artisans à proximité — ${activeWilayaName}`
                      : `Nearby artisans — ${activeWilayaName}`}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-tealPalm">
                    <span className="w-2 h-2 rounded-full bg-tealPalm animate-pulse" />
                    <span>{lang === 'ar' ? 'متوفرون الآن' : lang === 'fr' ? 'Disponibles' : 'Available now'}</span>
                  </span>
                </div>

                <svg
                  aria-label={
                    lang === 'ar'
                      ? 'رسم توضيحي لمواقع الحرفيين القريبين'
                      : lang === 'fr'
                      ? 'Carte illustrative des artisans à proximité'
                      : 'Nearby artisans map'
                  }
                  className="w-full h-auto rounded-xl bg-[#faf9f5] border border-sandBorder"
                  role="img"
                  viewBox="0 0 440 320"
                >
                  <path d="M0 260 Q110 240 220 265 T440 250 L440 320 L0 320 Z" fill="#eae8e3" opacity="0.65" />
                  <path d="M20 70 L420 70 M20 155 L420 155 M20 230 L420 230" stroke="#e2dfd7" strokeLinecap="round" strokeWidth="6" />
                  <path d="M95 15 L95 305 M220 15 L220 305 M340 15 L340 305" stroke="#e2dfd7" strokeLinecap="round" strokeWidth="6" />
                  <path d="M40 290 L380 35" stroke="#d9d5cb" strokeDasharray="6 6" strokeWidth="4" />
                  <g opacity="0.35" transform="translate(365, 215)">
                    <path d="M18 45 L18 15" stroke="#0b3b48" strokeLinecap="round" strokeWidth="3" />
                    <path d="M18 15 C10 8 4 12 2 18 M18 15 C26 8 32 12 34 18 M18 15 C12 4 18 0 22 4" fill="none" stroke="#0b3b48" strokeLinecap="round" strokeWidth="2" />
                  </g>
                  <g transform="translate(95, 70)">
                    <circle cx="0" cy="0" fill="#ffffff" r="16" stroke="#0b3b48" strokeWidth="2" />
                    <path d="M-4 4 L4 -4 M2 -6 L6 -2" stroke="#0b3b48" strokeLinecap="round" strokeWidth="2" />
                  </g>
                  <g transform="translate(340, 155)">
                    <circle cx="0" cy="0" fill="#ffffff" r="16" stroke="#0b3b48" strokeWidth="2" />
                    <path d="M1 -6 L-4 1 H1 L-1 6 L4 -1 H-1 Z" fill="#d97706" />
                  </g>
                  <g transform="translate(95, 230)">
                    <circle cx="0" cy="0" fill="#ffffff" r="16" stroke="#0b3b48" strokeWidth="2" />
                    <circle cx="0" cy="0" fill="none" r="4" stroke="#0b3b48" strokeWidth="2" />
                  </g>
                  <g transform="translate(220, 155)">
                    <circle cx="0" cy="0" fill="#0b3b48" opacity="0.12" r="28" />
                    <circle cx="0" cy="0" fill="#0b3b48" r="12" />
                    <circle cx="0" cy="0" fill="#ffffff" r="4" />
                  </g>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. FOUR SERVICE SHORTCUTS */}
      <section className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 lg:py-16" id="services">
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <h2 className="text-lg sm:text-2xl font-bold text-inkPrimary">
            {lang === 'ar'
              ? 'الخدمات الأكثر طلباً'
              : lang === 'fr'
              ? 'Services les plus demandés'
              : 'Most Requested Services'}
          </h2>
        </div>

        {/* Mobile 2x2 grid / Desktop 4-col grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {shortcuts.map((item) => (
            <Link
              key={item.categorySlug}
              href={`/${lang}/request?category=${encodeURIComponent(item.categorySlug)}${selectedCommune ? `&communeId=${selectedCommune}` : ''}`}
              className="group min-w-0 bg-white border border-sandBorder rounded-2xl p-3.5 sm:p-6 flex md:flex-col items-center md:items-start gap-2.5 sm:gap-4 hover:border-tealPalm transition-colors md:min-h-[120px]"
            >
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-sandLight text-tealPalm flex items-center justify-center group-hover:bg-tealPalm group-hover:text-white transition-colors shrink-0">
                <span className="material-symbols-outlined text-[22px] sm:text-[24px]">{item.icon}</span>
              </div>
              <span className="text-xs sm:text-lg font-semibold text-inkPrimary leading-snug">
                {item.title}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. THREE-STEP "كيفاش تخدم" SECTION */}
      <section className="hidden md:block bg-sandLight border-y border-sandBorder py-14 lg:py-20" id="how-it-works">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="max-w-xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-inkPrimary">
              {lang === 'ar' ? 'كيفاش تخدم' : lang === 'fr' ? 'Comment ça marche' : 'How it works'}
            </h2>
            <p className="mt-2 text-base text-inkSecondary">
              {lang === 'ar'
                ? 'ثلاث خطوات بسيطة باش تلقى الحرفي المناسب في منطقتك.'
                : lang === 'fr'
                ? 'Trois étapes simples pour trouver le bon artisan près de chez vous.'
                : 'Three simple steps to connect with the right verified artisan.'}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            <div className="bg-white rounded-2xl border border-sandBorder p-6 sm:p-7">
              <div className="w-10 h-10 rounded-full bg-tealPalm text-white font-bold flex items-center justify-center mb-5">1</div>
              <h3 className="text-lg font-bold text-inkPrimary">
                {lang === 'ar' ? 'أوصف المشكل' : lang === 'fr' ? 'Décrivez la panne' : 'Describe the issue'}
              </h3>
              <p className="mt-2 text-sm sm:text-base text-inkSecondary leading-relaxed">
                {lang === 'ar'
                  ? 'مع إمكانية إرسال رسالة صوتية بالدارجة مدتها 30 ثانية'
                  : lang === 'fr'
                  ? 'Ajoutez des photos ou un mémo vocal de 30 secondes en Darija.'
                  : 'With optional photos or a 30-second voice memo in Darija.'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-sandBorder p-6 sm:p-7">
              <div className="w-10 h-10 rounded-full bg-tealPalm text-white font-bold flex items-center justify-center mb-5">2</div>
              <h3 className="text-lg font-bold text-inkPrimary">
                {lang === 'ar' ? 'قارن حتى 3 عروض أسعار موثقة' : lang === 'fr' ? 'Comparez jusqu’à 3 devis' : 'Compare up to 3 quotes'}
              </h3>
              <p className="mt-2 text-sm sm:text-base text-inkSecondary leading-relaxed">
                {lang === 'ar'
                  ? 'استقبل عروض واضحة من حرفيين قريبين ليك وقارن السعر والتقييمات.'
                  : lang === 'fr'
                  ? 'Recevez des devis clairs d’artisans locaux vérifiés et comparez les tarifs.'
                  : 'Receive clear quotes from nearby vetted pros and compare pricing.'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-sandBorder p-6 sm:p-7">
              <div className="w-10 h-10 rounded-full bg-tealPalm text-white font-bold flex items-center justify-center mb-5">3</div>
              <h3 className="text-lg font-bold text-inkPrimary">
                {lang === 'ar' ? 'اقبل العرض وتواصل مع الحرفي مباشرة' : lang === 'fr' ? 'Acceptez et appelez' : 'Accept & connect directly'}
              </h3>
              <p className="mt-2 text-sm sm:text-base text-inkSecondary leading-relaxed">
                {lang === 'ar'
                  ? 'بعد ما تختار العرض اللي يناسبك، يظهر رقم الهاتف وتتفقوا على الموعد.'
                  : lang === 'fr'
                  ? 'Une fois le devis accepté, le numéro est dévoilé pour convenir du rendez-vous.'
                  : 'Only when you accept a quote is your phone number shared.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. COMPACT TRUST STRIP */}
      <section className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10">
        <div className="bg-white border border-sandBorder rounded-2xl p-5 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amberSoft text-amberTrust flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">verified_user</span>
            </div>
            <span className="text-sm sm:text-base font-semibold text-inkPrimary">
              {lang === 'ar'
                ? 'حرفيين موثقين بالبطاقة البيومترية'
                : lang === 'fr'
                ? 'Artisans vérifiés par pièce d’identité'
                : 'KYC Biometric ID Verified Artisans'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sandLight text-tealPalm flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">payments</span>
            </div>
            <span className="text-sm sm:text-base font-semibold text-inkPrimary">
              {lang === 'ar'
                ? 'بدون عمولة على الدفع نقداً'
                : lang === 'fr'
                ? '0% de commission sur le paiement cash'
                : 'Zero commission on cash payments'}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sandLight text-tealPalm flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">lock</span>
            </div>
            <span className="text-sm sm:text-base font-semibold text-inkPrimary">
              {lang === 'ar'
                ? 'رقمك يظهر للحرفي غير بعد قبول العرض'
                : lang === 'fr'
                ? 'Numéro masqué jusqu’à l’acceptation'
                : 'Phone hidden until quote acceptance'}
            </span>
          </div>
        </div>
      </section>

      {/* 5. LOCAL PROOF BLOCK & ARTISAN CALLOUT */}
      <section className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 pb-12 sm:pb-16" id="for-artisans">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Local Proof Block */}
          <div className="hidden md:flex lg:col-span-6 bg-white border border-sandBorder rounded-2xl p-6 sm:p-8 flex-col justify-between">
            <div>
              <div aria-label="5 stars" className="flex items-center gap-1 text-amberTrust mb-4">
                <span>★</span><span>★</span><span>★</span><span>★</span><span>★</span>
              </div>
              <blockquote className="text-base sm:text-lg text-inkPrimary leading-relaxed font-medium">
                {lang === 'ar'
                  ? '"كان عندي تسرب ماء في الكوزينة في حي العالية، بعثت رسالة صوتية في اقضيلي، وفي أقل من ساعة وصلوني زوج عروض أسعار واضحين. اخترت الحرفي اللي قريب ليا وجا في وقتو."'
                  : lang === 'fr'
                  ? '"J’avais une fuite d’eau à El Alia, j’ai envoyé un mémo vocal sur Eqdili et en moins d’une heure j’ai reçu deux devis clairs. J’ai choisi le plombier le plus proche."'
                  : '"I had a kitchen leak in El Alia, sent a voice note on Eqdili, and received two clear quotes within an hour."'}
              </blockquote>
            </div>
            <div className="mt-6 pt-4 border-t border-sandBorder flex items-center justify-between text-sm text-inkSecondary">
              <span className="font-semibold text-inkPrimary">
                {lang === 'ar' ? 'عبد الرحمن م.' : 'Abderrahmane M.'}
              </span>
              <span>{lang === 'ar' ? 'حي العالية، بسكرة' : 'El Alia, Biskra'}</span>
            </div>
          </div>

          {/* Artisan Callout */}
          <div className="lg:col-span-6 bg-tealPalm text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-4">
                {lang === 'ar' ? 'للحرفيين في الولاية' : lang === 'fr' ? 'Pour les artisans' : 'For Local Pros'}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold leading-snug">
                {lang === 'ar'
                  ? 'حرفي محترف؟ انضم لاقضيلي واستقبل طلبات قريبة ليك'
                  : lang === 'fr'
                  ? 'Artisan qualifié ? Rejoignez Eqdili et recevez des demandes locales'
                  : 'Skilled artisan? Join Eqdili and receive verified local leads'}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-white/85 leading-relaxed">
                {lang === 'ar'
                  ? 'سجّل حسابك مجاناً، وثّق بطاقتك، وابدأ في إرسال عروض الأسعار للزبائن في بلديتك.'
                  : lang === 'fr'
                  ? 'Inscrivez-vous gratuitement, vérifiez votre carte d’identité et envoyez des devis dans votre commune.'
                  : 'Register free, verify your biometric ID, and send quotes in your commune.'}
              </p>
            </div>
            <div className="mt-6">
              <Link
                href={`/${lang}/auth/register/pro`}
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-xl bg-white text-tealPalm font-semibold text-sm sm:text-base hover:bg-sandLight transition-colors"
              >
                {lang === 'ar' ? 'انضم كحرفي' : lang === 'fr' ? 'Devenir Artisan' : 'Join as a Pro'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <MobileBottomNav lang={lang} activeTab="home" />
    </div>
  );
}

// --- MAIN ROUTE CONTROLLER ---
function MainHomeContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const notice = searchParams?.get('notice');

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const syncUser = async () => {
      const token = localStorage.getItem('eqdili_token');
      if (!token) {
        if (localStorage.getItem('eqdili_user')) {
          clearAuthSession(true);
        }
        if (!cancelled) {
          setCurrentUser(null);
          setAuthChecked(true);
        }
        return;
      }

      try {
        const verified = await fetchCurrentUser(token);
        if (cancelled) return;
        setAuthSession(token, verified, true);
        setCurrentUser(verified);
        if (verified.role === 'PRO') {
          router.replace(`/${lang}/pro${notice ? `?notice=${encodeURIComponent(notice)}` : ''}`);
          return;
        } else if (verified.role === 'ADMIN') {
          router.replace(`/${lang}/admin`);
          return;
        }
      } catch {
        if (cancelled) return;
        clearAuthSession(true);
        setCurrentUser(null);
      }
      if (!cancelled) {
        setAuthChecked(true);
      }
    };

    syncUser();
    window.addEventListener('auth-change', syncUser);
    window.addEventListener('storage', syncUser);

    return () => {
      cancelled = true;
      window.removeEventListener('auth-change', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, [lang, notice, router]);

  if (!authChecked || currentUser?.role === 'PRO' || currentUser?.role === 'ADMIN') {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (currentUser && currentUser.role === 'CUSTOMER') {
    return <CustomerDashboard lang={lang} currentUser={currentUser} notice={notice} />;
  }

  return <PublicLandingPage lang={lang} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <MainHomeContent />
    </Suspense>
  );
}
