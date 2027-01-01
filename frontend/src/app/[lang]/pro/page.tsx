'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatWilayaName,
  formatUrgency,
} from '@/lib/translations';
import {
  fetchProLeads,
  fetchMyQuotes,
  ensureChatRoom,
  submitQuote,
  fetchKycStatus,
  submitKyc,
  uploadFile,
  fetchProProfile,
  getFileUrl,
} from '@/lib/api';
import {
  KycStatusInfo,
  ProProfileSummary,
  ProQuoteItem,
  ServiceRequestItem,
  getErrorCode,
  getErrorMessage,
} from '@/lib/types';
import ProShell from '@/components/ProShell';

function ProPortalContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const notice = searchParams?.get('notice');

  const [activeTab, setActiveTab] = useState<'leads' | 'quotes'>('leads');
  const [leads, setLeads] = useState<ServiceRequestItem[]>([]);
  const [myQuotes, setMyQuotes] = useState<ProQuoteItem[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [startingChatLeadId, setStartingChatLeadId] = useState<string | null>(null);
  const [lastQuoteRoomId, setLastQuoteRoomId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [proProfile, setProProfile] = useState<ProProfileSummary | null>(null);
  const [kycInfo, setKycInfo] = useState<KycStatusInfo | null>(null);

  // Filter states
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [communeFilter, setCommuneFilter] = useState<string>('all');

  // Selected Lead + Quote Form State
  const [selectedLead, setSelectedLead] = useState<ServiceRequestItem | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [quotePrice, setQuotePrice] = useState<string>('2500');
  const [quoteDuration, setQuoteDuration] = useState<string>(
    lang === 'ar' ? 'اليوم، خلال ساعتين' : lang === 'fr' ? 'Aujourd’hui, sous 2h' : 'Today, within 2h'
  );
  const [quoteNote, setQuoteNote] = useState<string>('');
  const [confirmSpend, setConfirmSpend] = useState<boolean>(false);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteErrorCode, setQuoteErrorCode] = useState<string | null>(null);

  // KYC Modal State
  const [kycDialogOpen, setKycDialogOpen] = useState(false);
  const [ninNumber, setNinNumber] = useState('');
  const [cniFrontFile, setCniFrontFile] = useState<File | null>(null);
  const [cniBackFile, setCniBackFile] = useState<File | null>(null);
  const [artisanCardFile, setArtisanCardFile] = useState<File | null>(null);
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [kycSuccessMsg, setKycSuccessMsg] = useState<string | null>(null);

  const loadProfileAndKyc = () => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      fetchProProfile(token)
        .then((data) => setProProfile(data))
        .catch(() => {});
      fetchKycStatus(token)
        .then((data) => setKycInfo(data))
        .catch(() => {});
    }
  };

  const fetchLeadsData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token') || undefined;
    fetchProLeads(token)
      .then((data: ServiceRequestItem[]) => {
        if (Array.isArray(data)) {
          setLeads(data);
          setSelectedLead((prev) => {
            if (prev) return prev;
            if (data.length > 0) {
              setQuotePrice(String(data[0].estimatedPrice || 2500));
              return data[0];
            }
            return null;
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const fetchMyQuotesData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;
    fetchMyQuotes(token)
      .then((data: ProQuoteItem[]) => {
        if (Array.isArray(data)) setMyQuotes(data);
      })
      .catch(() => {})
      .finally(() => setQuotesLoading(false));
  }, []);

  const loadLeads = useCallback(() => {
    setLoading(true);
    setQuotesLoading(true);
    fetchLeadsData();
    fetchMyQuotesData();
  }, [fetchLeadsData, fetchMyQuotesData]);

  useEffect(() => {
    loadProfileAndKyc();
    fetchLeadsData();
    fetchMyQuotesData();
  }, [fetchLeadsData, fetchMyQuotesData]);

  const handleMessageClient = async (requestId: string, existingRoomId?: string | null) => {
    if (existingRoomId) {
      router.push(`/${lang}/chat/${existingRoomId}`);
      return;
    }
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;
    setStartingChatLeadId(requestId);
    try {
      const room = (await ensureChatRoom({ requestId }, token)) as { id?: string };
      if (room?.id) {
        router.push(`/${lang}/chat/${room.id}`);
      }
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Failed to start chat'));
    } finally {
      setStartingChatLeadId(null);
    }
  };

  const handleSelectLead = (lead: ServiceRequestItem, openMobile = false) => {
    setSelectedLead(lead);
    setQuoteError(null);
    setQuoteErrorCode(null);
    setQuoteSuccessMsg(null);
    setLastQuoteRoomId(null);
    setConfirmSpend(false);
    setQuotePrice(String(lead.estimatedPrice || 2500));
    if (openMobile) setMobileSheetOpen(true);
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !confirmSpend) return;

    setQuoteError(null);
    setQuoteErrorCode(null);
    setQuoteSubmitting(true);

    try {
      const token = localStorage.getItem('eqdili_token') || '';
      const payload = {
        requestId: selectedLead.id,
        estimatedPriceMinDzd: Number(quotePrice) || 2500,
        message: quoteNote.trim()
          ? `${quoteNote.trim()} (${quoteDuration})`
          : `${quoteDuration}`,
      };

      const submitted = (await submitQuote(payload, token)) as { chatRoomId?: string | null };
      setQuoteSuccessMsg(t.quoteSubmittedSuccess);
      setLastQuoteRoomId(submitted?.chatRoomId || null);
      setConfirmSpend(false);
      setQuoteNote('');
      loadLeads();
      loadProfileAndKyc();
    } catch (err: unknown) {
      const code = getErrorCode(err);
      setQuoteErrorCode(code || null);
      if (code === 'EMAIL_NOT_VERIFIED') {
        setQuoteError(t.emailNotVerifiedAction);
      } else {
        setQuoteError(
          getErrorMessage(
            err,
            lang === 'ar'
              ? 'خطأ في إرسال عرض السعر'
              : lang === 'fr'
              ? 'Erreur lors de l’envoi du devis'
              : 'Error submitting quote',
          )
        );
      }
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError(null);
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setKycError(
        lang === 'ar'
          ? 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً.'
          : lang === 'fr'
          ? 'Session expirée, veuillez vous reconnecter.'
          : 'Session expired. Please sign in again.'
      );
      return;
    }
    const trimmedNin = ninNumber.trim();
    if (!/^\d{18}$/.test(trimmedNin)) {
      setKycError(
        lang === 'ar'
          ? 'رقم التعريف الوطني (NIN) يجب أن يتكون من 18 رقماً بالضبط'
          : lang === 'fr'
          ? 'Le numéro NIN doit contenir exactement 18 chiffres'
          : 'National ID Number (NIN) must be exactly 18 digits'
      );
      return;
    }
    if (!cniFrontFile || !cniBackFile) {
      setKycError(
        lang === 'ar'
          ? 'يرجى رفع وجه وظهر بطاقة التعريف'
          : lang === 'fr'
          ? 'Veuillez téléverser le recto et le verso de votre pièce d’identité'
          : 'Please upload both front and back of your ID card'
      );
      return;
    }

    setKycSubmitting(true);
    try {
      const [frontRes, backRes] = await Promise.all([
        uploadFile(cniFrontFile, 'document', token),
        uploadFile(cniBackFile, 'document', token),
      ]);

      let artisanCardUrl: string | undefined;
      if (artisanCardFile) {
        const artisanRes = await uploadFile(artisanCardFile, 'document', token);
        artisanCardUrl = artisanRes.url;
      }

      await submitKyc(
        {
          ninNumber: trimmedNin,
          idCardFrontUrl: frontRes.url,
          idCardBackUrl: backRes.url,
          artisanCardUrl,
        },
        token
      );

      setKycSuccessMsg(
        lang === 'ar'
          ? 'تم إرسال وثائق التوثيق بنجاح! سيتم مراجعتها في أقرب وقت.'
          : lang === 'fr'
          ? 'Documents KYC soumis avec succès ! Ils seront examinés rapidement.'
          : 'KYC documents submitted successfully! Our team will review them shortly.'
      );
      loadProfileAndKyc();
      setTimeout(() => {
        setKycDialogOpen(false);
      }, 1600);
    } catch (err: unknown) {
      setKycError(getErrorMessage(err, 'Error submitting KYC'));
    } finally {
      setKycSubmitting(false);
    }
  };

  const kycStatus = kycInfo?.kycStatus || proProfile?.kycStatus || 'UNSUBMITTED';
  const walletCredits = proProfile?.walletBalanceCredits ?? 0;
  const leadCost = 10;
  const remainingCredits = Math.max(0, walletCredits - leadCost);
  const insufficientCredits = walletCredits < leadCost;

  // Unique categories & communes from leads
  const uniqueCategories = Array.from(
    new Map(
      leads.flatMap((l) =>
        l.service?.slug ? [[l.service.slug, formatServiceName(l.service, lang)] as const] : []
      )
    ).entries()
  );
  const uniqueCommunes = Array.from(
    new Map(
      leads.flatMap((l) =>
        l.commune?.id ? [[String(l.commune.id), formatCommuneName(l.commune, lang)] as const] : []
      )
    ).entries()
  );

  const filteredLeads = leads.filter((lead) => {
    const matchCat = categoryFilter === 'all' || lead.service?.slug === categoryFilter;
    const matchCommune = communeFilter === 'all' || String(lead.commune?.id) === communeFilter;
    return matchCat && matchCommune;
  });

  const arrivalChips = [
    lang === 'ar' ? 'اليوم، خلال ساعتين' : lang === 'fr' ? 'Aujourd’hui, sous 2h' : 'Today, within 2h',
    lang === 'ar' ? 'غداً صباحاً' : lang === 'fr' ? 'Demain matin' : 'Tomorrow morning',
    lang === 'ar' ? 'مدة الإنجاز ~1 ساعة' : lang === 'fr' ? 'Durée ~1 heure' : 'Duration ~1 hr',
  ];

  const renderQuotePanelContent = () => {
    if (!selectedLead) {
      return (
        <div className="bg-surface-container-lowest rounded-xl p-6 elevation-1 border border-border-subtle text-center space-y-2">
          <span className="material-symbols-outlined text-[32px] text-text-tertiary">touch_app</span>
          <p className="text-sm font-semibold text-primary">
            {lang === 'ar'
              ? 'اختر طلباً من القائمة لتقديم عرضك'
              : lang === 'fr'
              ? 'Sélectionnez une demande pour envoyer un devis'
              : 'Select a request from the list to send a quote'}
          </p>
        </div>
      );
    }

    const distanceUnit = lang === 'ar' ? 'كم' : 'km';

    return (
      <form onSubmit={handleQuoteSubmit} className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
          <h2 className="text-base font-bold text-primary">
            {lang === 'ar' ? 'تأكيد إرسال العرض' : lang === 'fr' ? 'Envoyer votre devis' : 'Confirm Quote'}
          </h2>
          <span className="material-symbols-outlined text-[22px] text-secondary">verified_user</span>
        </div>

        {/* Selected Lead Summary */}
        <div className="bg-surface-warm rounded-lg p-3 space-y-1">
          <span className="text-[11px] font-semibold text-text-secondary">
            {lang === 'ar' ? 'الطلب المحدد' : lang === 'fr' ? 'Demande sélectionnée' : 'Selected Request'}
          </span>
          <p className="text-sm font-bold text-primary">
            {formatServiceName(selectedLead.service, lang)}
          </p>
          <p className="text-xs text-text-secondary">
            {formatCommuneName(selectedLead.commune, lang)}
            {selectedLead.distanceKm !== undefined
              ? ` • ${Number(selectedLead.distanceKm).toFixed(1)} ${distanceUnit}`
              : ''}
          </p>
        </div>

        {/* Proposed Price (DZD) */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-primary" htmlFor="quote-price">
            {t.quotePriceLabel}
          </label>
          <div className="relative flex items-center" dir="ltr">
            <input
              id="quote-price"
              type="number"
              min={500}
              required
              value={quotePrice}
              onChange={(e) => setQuotePrice(e.target.value)}
              className="w-full min-h-[48px] bg-surface-container-lowest border border-border-strong rounded-xl pl-4 pr-14 text-base font-bold text-primary outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/15 ltr-override"
            />
            <span className="absolute right-4 text-xs font-bold text-text-secondary pointer-events-none">
              {lang === 'ar' ? 'دج' : 'DZD'}
            </span>
          </div>
          <p className="flex items-center gap-1 text-[11px] text-secondary">
            <span className="material-symbols-outlined text-[14px]">verified</span>
            <span>
              {lang === 'ar'
                ? 'السعر النهائي المتفق عليه بدون أي عمولة إضافية'
                : lang === 'fr'
                ? '0% de commission sur le paiement en espèces'
                : '0% commission on cash payments'}
            </span>
          </p>
        </div>

        {/* Arrival / Duration Chips */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-primary">
            {lang === 'ar' ? 'وقت الوصول أو الإنجاز المتوقع' : t.quoteDurationLabel}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {arrivalChips.map((chip) => {
              const active = quoteDuration === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuoteDuration(chip)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'border-primary-container bg-primary-container text-on-primary'
                      : 'border-border-subtle bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Note */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-primary" htmlFor="quote-note">
            {t.quoteNoteLabel}
          </label>
          <textarea
            id="quote-note"
            rows={2}
            value={quoteNote}
            onChange={(e) => setQuoteNote(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'مثال: أحضر معي قطع الغيار اللازمة للفحص...'
                : lang === 'fr'
                ? 'Ex: J’apporte les pièces nécessaires...'
                : 'E.g. I bring the necessary diagnostic tools and spare parts...'
            }
            className="w-full rounded-xl border border-border-strong bg-surface-container-lowest p-3 text-xs text-on-surface placeholder:text-text-tertiary outline-none focus:border-primary-container resize-none"
          />
        </div>

        {/* Credit Spend Calculation */}
        <div className="bg-surface-tint-teal rounded-lg p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-on-surface-variant">
              {lang === 'ar' ? 'تكلفة تقديم العرض:' : lang === 'fr' ? 'Coût du devis :' : 'Quote cost:'}
            </span>
            <span className="font-bold text-primary">
              {leadCost} {t.points}
            </span>
          </div>
          <div className="pt-2 border-t border-outline-variant/40">
            <p className="text-xs font-semibold text-secondary">
              {lang === 'ar'
                ? `الرصيد الحالي: ${walletCredits} نقطة ← المتبقي بعد الإرسال: ${remainingCredits} نقطة`
                : lang === 'fr'
                ? `Solde : ${walletCredits} → Restant : ${remainingCredits} pts`
                : `Balance: ${walletCredits} → Remaining: ${remainingCredits} pts`}
            </p>
          </div>
        </div>

        {insufficientCredits && (
          <div className="bg-amber-bg/70 border border-amber-star/40 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-tertiary-fixed-variant">
              {lang === 'ar'
                ? 'رصيدك غير كافٍ (أقل من 10 نقاط)'
                : lang === 'fr'
                ? 'Solde insuffisant (< 10 pts)'
                : 'Insufficient balance (< 10 pts)'}
            </span>
            <Link
              href={`/${lang}/pro/wallet`}
              className="text-xs font-bold text-primary-container hover:underline whitespace-nowrap"
            >
              {lang === 'ar' ? 'اشحن رصيدك الآن' : lang === 'fr' ? 'Recharger' : 'Top up'}
            </Link>
          </div>
        )}

        {/* Explicit Confirmation Checkbox */}
        <label className="flex items-start gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-surface-subtle transition-colors select-none">
          <input
            type="checkbox"
            checked={confirmSpend}
            onChange={(e) => setConfirmSpend(e.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-border-strong text-primary-container focus:ring-primary-container cursor-pointer shrink-0"
          />
          <span className="text-xs font-medium text-on-surface leading-relaxed">
            {lang === 'ar'
              ? 'أؤكد خصم 10 نقاط لمراجعة وإرسال عرض السعر'
              : lang === 'fr'
              ? 'Je confirme la déduction de 10 points pour envoyer ce devis'
              : 'I confirm deducting 10 points to send this quote'}
          </span>
        </label>

        {quoteError && (
          <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-semibold space-y-2">
            <p>{quoteError}</p>
            {quoteErrorCode === 'EMAIL_NOT_VERIFIED' && (
              <Link
                href={`/${lang}/auth/verify-email`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-xs font-bold hover:bg-brand-emerald transition-colors"
              >
                <span>{t.emailNotVerifiedCta}</span>
              </Link>
            )}
          </div>
        )}

        {quoteSuccessMsg && (
          <div className="p-3 rounded-lg bg-secondary-container/60 text-secondary text-xs font-bold text-center space-y-2">
            <p>{quoteSuccessMsg}</p>
            {lastQuoteRoomId && (
              <Link
                href={`/${lang}/chat/${lastQuoteRoomId}`}
                className="inline-flex min-h-[36px] px-4 rounded-lg bg-primary-container text-on-primary text-xs font-bold items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">chat</span>
                <span>{t.chatContinueChat}</span>
              </Link>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={!confirmSpend || quoteSubmitting || insufficientCredits}
          className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-sm transition-all disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          {quoteSubmitting ? t.loading : t.confirmQuote}
        </button>
      </form>
    );
  };

  return (
    <ProShell lang={lang} activeNav="leads" creditsOverride={walletCredits} kycStatusOverride={kycStatus}>
      <div className="space-y-6">
        {(notice === 'unauthorized' || notice === 'customer_only') && (
          <div className="bg-amber-bg/70 border border-amber-star/40 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-on-tertiary-fixed">
            <span className="material-symbols-outlined text-[20px] shrink-0">info</span>
            <span>
              {notice === 'customer_only'
                ? lang === 'ar'
                  ? 'أنت مسجل كحرفي. لتقديم طلب إصلاح كزبون يرجى استخدام حساب زبون.'
                  : lang === 'fr'
                  ? 'Vous êtes connecté en tant qu’artisan. Utilisez un compte client pour publier une demande.'
                  : 'You are signed in as a Pro. Use a customer account to post a service request.'
                : lang === 'ar'
                ? 'ليست لديك صلاحية الوصول إلى تلك الصفحة.'
                : lang === 'fr'
                ? 'Vous n’avez pas l’autorisation d’accéder à cette page.'
                : 'You do not have permission to access that page.'}
            </span>
          </div>
        )}

        {/* KYC Alert Banner if not approved */}
        {kycStatus !== 'APPROVED' && (
          <div className="bg-amber-bg/60 border border-amber-star/40 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-bg text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">verified_user</span>
              </div>
              <div>
                <h2 className="text-sm font-bold text-on-tertiary-fixed">
                  {kycStatus === 'PENDING'
                    ? lang === 'ar'
                      ? 'ملف التوثيق قيد المراجعة'
                      : lang === 'fr'
                      ? 'Vérification KYC en cours'
                      : 'KYC Verification Under Review'
                    : lang === 'ar'
                    ? 'وثّق حسابك لاستقبال طلبات الزبائن'
                    : lang === 'fr'
                    ? 'Vérifiez votre identité (KYC)'
                    : 'Verify Your Identity (KYC)'}
                </h2>
                <p className="text-xs text-on-tertiary-fixed-variant mt-0.5 leading-relaxed">
                  {kycStatus === 'PENDING'
                    ? lang === 'ar'
                      ? 'يقوم فريقنا بمراجعة بطاقتك البيومترية لتفعيل استقبال الطلبات.'
                      : lang === 'fr'
                      ? 'Votre dossier est en cours de validation par notre équipe.'
                      : 'Our team is reviewing your biometric ID card to unlock customer leads.'
                    : lang === 'ar'
                    ? 'ارفع صورة البطاقة البيومترية (الوجه والظهر) لتفعيل حسابك والظهور للزبائن.'
                    : lang === 'fr'
                    ? 'Téléversez votre pièce d’identité (recto/verso) pour recevoir des demandes clients.'
                    : 'Upload your biometric ID card (front & back) to unlock customer leads.'}
                </p>
              </div>
            </div>
            {kycStatus !== 'PENDING' && (
              <button
                type="button"
                onClick={() => setKycDialogOpen(true)}
                className="min-h-[42px] px-4 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {lang === 'ar' ? 'إرسال وثائق التوثيق' : lang === 'fr' ? 'Soumettre KYC' : 'Submit KYC'}
              </button>
            )}
          </div>
        )}

        {/* Grid: 8-col Leads Feed + 4-col Sticky Quote Confirmation Panel */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Primary Feed */}
          <section className="xl:col-span-8 space-y-5">
            {/* Heading & Tabs */}
            <div className="bg-surface-container-lowest rounded-xl p-5 elevation-1 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-primary">
                    {proProfile?.wilaya
                      ? lang === 'ar'
                        ? `طلبات الزبائن في ${formatWilayaName(proProfile.wilaya, lang)}`
                        : lang === 'fr'
                        ? `Demandes clients — ${formatWilayaName(proProfile.wilaya, lang)}`
                        : `Customer Requests in ${formatWilayaName(proProfile.wilaya, lang)}`
                      : lang === 'ar'
                      ? 'فرص العمل المتاحة'
                      : lang === 'fr'
                      ? 'Demandes clients récentes'
                      : 'Recent Customer Requests'}
                  </h1>
                  <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                    {lang === 'ar'
                      ? 'طلبات الزبائن القريبة من نطاق عملك'
                      : t.proLeadsSub}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 bg-surface-subtle p-1 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('leads')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'leads'
                        ? 'bg-surface-container-lowest text-primary shadow-xs'
                        : 'text-text-secondary hover:text-primary'
                    }`}
                  >
                    {t.chatTabNewLeads} ({filteredLeads.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('quotes');
                      setQuotesLoading(true);
                      fetchMyQuotesData();
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'quotes'
                        ? 'bg-surface-container-lowest text-primary shadow-xs'
                        : 'text-text-secondary hover:text-primary'
                    }`}
                  >
                    {t.chatTabMyQuotes} ({myQuotes.length})
                  </button>
                </div>
              </div>

              {activeTab === 'leads' && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border-subtle">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      categoryFilter === 'all'
                        ? 'bg-primary-container text-on-primary'
                        : 'bg-surface-subtle text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {lang === 'ar' ? 'الكل' : lang === 'fr' ? 'Tout' : 'All'}
                  </button>
                  {uniqueCategories.map(([slug, label]) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => setCategoryFilter(slug)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        categoryFilter === slug
                          ? 'bg-primary-container text-on-primary'
                          : 'bg-surface-subtle text-on-surface-variant hover:bg-surface-container-high'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  value={communeFilter}
                  onChange={(e) => setCommuneFilter(e.target.value)}
                  className="w-full sm:w-48 rounded-lg border border-border-subtle bg-surface-subtle text-on-surface text-xs font-semibold py-2 px-3 outline-none focus:border-primary-container"
                >
                  <option value="all">
                    {lang === 'ar' ? 'كل البلديات' : lang === 'fr' ? 'Toutes communes' : 'All communes'}
                  </option>
                  {uniqueCommunes.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              )}
            </div>

            {activeTab === 'quotes' ? (
              quotesLoading ? (
                <div className="bg-surface-container-lowest rounded-xl p-8 elevation-1 text-center">
                  <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-xs text-text-secondary">{t.loading}</p>
                </div>
              ) : myQuotes.length === 0 ? (
                <div className="bg-surface-container-lowest rounded-xl p-8 elevation-1 text-center space-y-3">
                  <span className="material-symbols-outlined text-[40px] text-secondary">chat_bubble_outline</span>
                  <h2 className="text-base font-bold text-primary">{t.chatNoQuotesYet}</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('leads')}
                    className="inline-flex min-h-[42px] px-5 rounded-lg bg-primary-container text-on-primary text-xs font-bold items-center cursor-pointer"
                  >
                    {t.chatBrowseLeads}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myQuotes.map((q) => {
                    const badgeClass =
                      q.status === 'ACCEPTED'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : q.status === 'DECLINED' || q.status === 'WITHDRAWN'
                        ? 'bg-error-container text-on-error-container'
                        : 'bg-amber-bg text-on-tertiary-fixed-variant';
                    const badgeLabel =
                      q.status === 'ACCEPTED'
                        ? t.chatOfferAcceptedBadge
                        : q.status === 'DECLINED' || q.status === 'WITHDRAWN'
                        ? t.chatOfferDeclinedBadge
                        : t.chatFilterOfferSent;

                    return (
                      <article
                        key={q.id}
                        className="bg-surface-container-lowest rounded-xl p-5 elevation-1 border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}`}>
                              {badgeLabel}
                            </span>
                            {(q.unreadCount || 0) > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold">
                                {q.unreadCount} {t.chatFilterUnread}
                              </span>
                            )}
                          </div>
                          <h2 className="text-base font-bold text-primary truncate">
                            {formatServiceName(q.request?.service, lang)}
                          </h2>
                          <p className="text-xs text-text-secondary">
                            {formatCommuneName(q.request?.commune, lang)} •{' '}
                            <span className="font-bold text-primary-container">
                              {Number(q.estimatedPriceMinDzd || 0).toLocaleString()} {t.dzdCurrency}
                            </span>
                          </p>
                          {q.message && (
                            <p className="text-xs text-text-tertiary line-clamp-1">{q.message}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={startingChatLeadId === q.requestId}
                          onClick={() => void handleMessageClient(q.requestId, q.chatRoomId)}
                          className="min-h-[42px] px-4 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[18px]">chat</span>
                          <span>{t.chatContinueChat}</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )
            ) : loading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="bg-surface-container-lowest rounded-xl p-6 elevation-1 animate-pulse space-y-3">
                    <div className="h-4 w-32 bg-surface-container-high rounded" />
                    <div className="h-6 w-64 bg-surface-container-low rounded" />
                    <div className="h-10 w-full bg-surface-container-low rounded" />
                  </div>
                ))}
              </div>
            ) : kycStatus !== 'APPROVED' ? (
              <div className="bg-surface-container-lowest rounded-xl p-8 elevation-1 text-center space-y-3 border border-amber-star/30">
                <span className="material-symbols-outlined text-[40px] text-amber-star">lock_clock</span>
                <h2 className="text-base font-bold text-primary">
                  {lang === 'ar'
                    ? 'الطلبات مقفلة حتى توثيق الحساب'
                    : lang === 'fr'
                    ? 'Demandes verrouillées en attente de validation KYC'
                    : 'Customer leads are locked until KYC verification'}
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary max-w-md mx-auto">
                  {kycStatus === 'PENDING'
                    ? lang === 'ar'
                      ? 'تم استلام وثائقك وهي قيد المراجعة. ستظهر لك طلبات الزبائن فور الاعتماد.'
                      : lang === 'fr'
                      ? 'Vos documents sont en cours de vérification. Les demandes apparaîtront dès validation.'
                      : 'Your documents are under review. Leads will appear automatically once approved.'
                    : lang === 'ar'
                    ? 'لحماية الزبائن، يجب إرسال بطاقة التعريف البيومترية واعتمادها قبل استعراض الطلبات وتقديم العروض.'
                    : lang === 'fr'
                    ? 'Pour la sécurité des foyers, veuillez soumettre votre CNI avant de consulter les demandes.'
                    : 'To protect homeowners, biometric ID verification is required before viewing leads or quoting.'}
                </p>
                {kycStatus !== 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => setKycDialogOpen(true)}
                    className="inline-flex min-h-[42px] px-5 py-2 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold transition-colors items-center cursor-pointer"
                  >
                    {lang === 'ar' ? 'إرسال وثائق التوثيق' : lang === 'fr' ? 'Soumettre KYC' : 'Submit KYC'}
                  </button>
                )}
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-xl p-8 elevation-1 text-center space-y-3">
                <span className="material-symbols-outlined text-[40px] text-secondary">explore</span>
                <h2 className="text-base font-bold text-primary">
                  {lang === 'ar'
                    ? 'لا توجد طلبات متاحة حالياً في هذا الفلتر'
                    : lang === 'fr'
                    ? 'Aucune demande disponible'
                    : 'No customer requests available right now'}
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary max-w-md mx-auto">
                  {lang === 'ar'
                    ? 'وسّع نطاق التغطية أو أضف تخصصات أخرى لاستقبال المزيد من الطلبات.'
                    : lang === 'fr'
                    ? 'Élargissez votre zone de couverture pour recevoir plus de demandes.'
                    : 'Broaden your coverage area or add more services to receive more requests.'}
                </p>
                <Link
                  href={`/${lang}/pro/profile`}
                  className="inline-flex min-h-[42px] px-5 py-2 rounded-lg border border-primary-container text-primary-container hover:bg-primary-container hover:text-on-primary text-xs font-bold transition-colors items-center"
                >
                  {lang === 'ar' ? 'تعديل نطاق الخدمة' : t.servicesAndCoverage}
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredLeads.map((lead) => {
                  const isSelected = selectedLead?.id === lead.id;
                  const isEmergency = lead.urgency === 'EMERGENCY';
                  const distanceUnit = lang === 'ar' ? 'كم' : 'km';

                  return (
                    <article
                      key={lead.id}
                      onClick={() => handleSelectLead(lead, false)}
                      className={`bg-surface-container-lowest rounded-xl p-5 elevation-1 transition-all cursor-pointer ${
                        isSelected
                          ? 'border-2 border-primary-container'
                          : 'border border-border-subtle hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${
                            isEmergency
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-surface-tint-teal text-secondary'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isEmergency ? 'bg-error' : 'bg-secondary'
                            }`}
                          />
                          <span>{formatUrgency(lead.urgency, lang)}</span>
                        </span>
                        <span className="text-xs text-text-secondary">
                          {lead.createdAt
                            ? new Date(lead.createdAt).toLocaleDateString(
                                lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB',
                                { month: 'short', day: 'numeric' }
                              )
                            : ''}
                        </span>
                      </div>

                      <h2 className="text-lg font-bold text-primary mb-2">
                        {formatServiceName(lead.service, lang)}
                      </h2>

                      {lead.intakeResponses?.details && (
                        <p className="text-xs sm:text-sm text-text-secondary mb-3 line-clamp-2">
                          {lead.intakeResponses.details}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-text-secondary text-xs sm:text-sm mb-4">
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[18px] text-secondary">
                            location_on
                          </span>
                          <span>
                            {formatCommuneName(lead.commune, lang)}
                            {lead.distanceKm !== undefined
                              ? ` • ${Number(lead.distanceKm).toFixed(1)} ${distanceUnit}`
                              : ''}
                          </span>
                        </span>

                        {Array.isArray(lead.photoUrls) && lead.photoUrls.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[18px] text-text-tertiary">
                              photo_camera
                            </span>
                            <span>
                              {lead.photoUrls.length} {lang === 'ar' ? 'صور' : 'photos'}
                            </span>
                          </span>
                        )}

                        {lead.voiceNoteUrl && (
                          <span className="inline-flex items-center gap-1">
                            <span className="material-symbols-outlined text-[18px] text-text-tertiary">
                              mic
                            </span>
                            <span>
                              {lang === 'ar' ? 'رسالة صوتية' : lang === 'fr' ? 'Mémo vocal' : 'Voice note'}
                            </span>
                          </span>
                        )}
                      </div>

                      {/* Voice / Photo quick preview when selected */}
                      {isSelected && (lead.voiceNoteUrl || (lead.photoUrls && lead.photoUrls.length > 0)) && (
                        <div className="mb-4 space-y-2 p-3 rounded-lg bg-surface-subtle">
                          {lead.voiceNoteUrl && (
                            <audio controls src={getFileUrl(lead.voiceNoteUrl)} className="w-full h-9" />
                          )}
                          {Array.isArray(lead.photoUrls) && lead.photoUrls.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto">
                              {lead.photoUrls.map((url: string, idx: number) => (
                                <Image
                                  key={idx}
                                  src={getFileUrl(url)}
                                  alt={`lead-${idx}`}
                                  width={80}
                                  height={64}
                                  unoptimized
                                  className="w-20 h-16 rounded-lg object-cover border border-border-subtle shrink-0"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Explicit Privacy Notice (Strict Invariant) */}
                      <div className="flex items-start gap-2 bg-surface-warm rounded-lg p-3 mb-4">
                        <span className="material-symbols-outlined text-[18px] text-guarantee-blue shrink-0 mt-0.5">
                          lock
                        </span>
                        <p className="text-xs text-on-surface-variant">
                          {lang === 'ar'
                            ? 'اسم الزبون، رقم الهاتف، والعنوان الدقيق مخفية حتى قبول العرض'
                            : lang === 'fr'
                            ? 'Nom, téléphone et adresse exacte masqués jusqu’à acceptation du devis'
                            : 'Customer name, phone number, and exact address remain hidden until quote acceptance'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={startingChatLeadId === lead.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleMessageClient(lead.id, lead.existingChatRoomId);
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-lg border-[1.5px] border-primary-container text-primary-container hover:bg-surface-tint-teal text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[18px]">chat</span>
                          <span>
                            {lead.existingChatRoomId ? t.chatContinueChat : t.chatMessageClient}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectLead(lead, window.innerWidth < 1280);
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold transition-colors cursor-pointer"
                        >
                          {lang === 'ar'
                            ? 'راجع الطلب وقدّم عرضك'
                            : lang === 'fr'
                            ? 'Examiner & Envoyer un devis'
                            : 'Review & Send Quote'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Practical Broaden-Area Card */}
            <div className="bg-surface-container-low rounded-xl p-5 border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-full bg-surface-container-lowest text-primary-container flex items-center justify-center shrink-0 elevation-1">
                  <span className="material-symbols-outlined text-[22px]">explore</span>
                </span>
                <p className="text-sm text-on-surface leading-relaxed">
                  {lang === 'ar'
                    ? 'هل تبحث عن طلبات أكثر؟ وسّع نطاق الخدمة ليشمل بلديات مجاورة.'
                    : lang === 'fr'
                    ? 'Vous voulez plus de demandes ? Élargissez votre zone de couverture.'
                    : 'Want more requests? Broaden your coverage area to include neighboring communes.'}
                </p>
              </div>
              <Link
                href={`/${lang}/pro/profile`}
                className="shrink-0 min-h-[42px] px-4 py-2 rounded-lg border-[1.5px] border-primary-container text-primary-container hover:bg-primary-container hover:text-on-primary text-xs font-bold transition-colors flex items-center"
              >
                {lang === 'ar' ? 'تعديل نطاق الخدمة' : lang === 'fr' ? 'Modifier la zone' : 'Edit Coverage Area'}
              </Link>
            </div>
          </section>

          {/* Desktop Quote Confirmation Panel (4 cols) */}
          <aside className="hidden xl:block xl:col-span-4 sticky top-24">
            <div className="bg-surface-container-lowest rounded-xl p-5 elevation-2 border border-border-subtle">
              {renderQuotePanelContent()}
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Quote Submission Modal / Sheet (Stitch 15) */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 xl:hidden bg-forest-dark/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-surface-container-lowest w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-5 elevation-3">
            <div className="flex items-center justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-surface-subtle flex items-center justify-center text-text-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {renderQuotePanelContent()}
          </div>
        </div>
      )}

      {/* KYC Submission Modal */}
      {kycDialogOpen && (
        <div className="fixed inset-0 z-50 bg-forest-dark/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 elevation-3 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-primary">
                {lang === 'ar'
                  ? 'توثيق الهوية البيومترية (KYC)'
                  : lang === 'fr'
                  ? 'Vérification KYC'
                  : 'Biometric KYC Verification'}
              </h3>
              <button
                type="button"
                onClick={() => setKycDialogOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {kycSuccessMsg ? (
              <div className="p-5 text-center space-y-2 text-secondary font-bold text-sm">
                <span className="material-symbols-outlined text-[36px]">check_circle</span>
                <p>{kycSuccessMsg}</p>
              </div>
            ) : (
              <form onSubmit={handleKycSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-primary">
                      {lang === 'ar'
                        ? 'رقم التعريف الوطني (NIN)'
                        : lang === 'fr'
                        ? 'Numéro NIN'
                        : 'National ID Number (NIN)'}
                    </label>
                    <span
                      className={`text-[11px] font-semibold ltr-override ${
                        ninNumber.length === 18 ? 'text-secondary' : 'text-text-secondary'
                      }`}
                    >
                      {ninNumber.length}/18
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={18}
                    pattern="\d{18}"
                    required
                    value={ninNumber}
                    onChange={(e) => setNinNumber(e.target.value.replace(/\D/g, '').slice(0, 18))}
                    placeholder={
                      lang === 'ar'
                        ? 'رقم التعريف الوطني (18 رقماً)'
                        : lang === 'fr'
                        ? 'NIN à 18 chiffres'
                        : '18-digit NIN'
                    }
                    className="w-full min-h-[44px] rounded-lg border border-border-strong px-3 text-sm outline-none ltr-override"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    {lang === 'ar'
                      ? 'وجه بطاقة التعريف البيومترية'
                      : lang === 'fr'
                      ? 'Recto CNI'
                      : 'Biometric ID Front'}{' '}
                    *
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    required
                    onChange={(e) => setCniFrontFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    {lang === 'ar'
                      ? 'ظهر بطاقة التعريف البيومترية'
                      : lang === 'fr'
                      ? 'Verso CNI'
                      : 'Biometric ID Back'}{' '}
                    *
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    required
                    onChange={(e) => setCniBackFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    {lang === 'ar'
                      ? 'بطاقة الحرفي / السجل التجاري (اختياري)'
                      : lang === 'fr'
                      ? 'Carte Artisan / RC (optionnel)'
                      : 'Artisan Card / Trade Register (optional)'}
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setArtisanCardFile(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>

                {kycError && <p className="text-xs font-semibold text-error">{kycError}</p>}

                <button
                  type="submit"
                  disabled={kycSubmitting}
                  className="w-full min-h-[46px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-bold cursor-pointer disabled:opacity-50"
                >
                  {kycSubmitting
                    ? t.loading
                    : lang === 'ar'
                    ? 'إرسال للمراجعة'
                    : lang === 'fr'
                    ? 'Envoyer'
                    : 'Submit for Review'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </ProShell>
  );
}

export default function ProPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProPortalContent />
    </Suspense>
  );
}
