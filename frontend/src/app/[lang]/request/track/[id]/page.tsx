'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatStatus,
  formatUrgency,
} from '@/lib/translations';
import {
  fetchRequestDetails,
  acceptQuote,
  declineQuote,
  completeServiceRequest,
  submitReview,
  getFileUrl,
  clearAuthSession,
} from '@/lib/api';
import {
  ServiceRequestItem,
  getErrorMessage,
  getErrorStatus,
} from '@/lib/types';
import RoleGuard from '@/components/RoleGuard';

function RequestDetailsContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const requestId = params?.id as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const [request, setRequest] = useState<ServiceRequestItem | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('CUSTOMER');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quote Acceptance / Decline State
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [decliningQuoteId, setDecliningQuoteId] = useState<string | null>(null);
  const [acceptedPhone, setAcceptedPhone] = useState<string | null>(null);
  const [completingRequest, setCompletingRequest] = useState(false);

  // Review Dialog State
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const fetchRequestData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    const savedUser = localStorage.getItem('eqdili_user');
    if (savedUser) {
      try {
        const parsedRole = JSON.parse(savedUser)?.role || 'CUSTOMER';
        queueMicrotask(() => setCurrentUserRole(parsedRole));
      } catch {
        // ignore
      }
    }
    if (!token) {
      clearAuthSession();
      router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/request/track/${requestId}`)}`);
      return;
    }

    fetchRequestDetails(requestId, token)
      .then((data: ServiceRequestItem) => {
        setRequest(data);
        const accepted = data.quotes?.find((q) => q.status === 'ACCEPTED');
        if (accepted && accepted.pro?.user?.phoneNumber) {
          setAcceptedPhone(accepted.pro.user.phoneNumber);
        }
      })
      .catch((err: unknown) => {
        const status = getErrorStatus(err);
        if (status === 401) {
          clearAuthSession();
          router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/request/track/${requestId}`)}`);
          return;
        }
        if (status === 403) {
          setError(
            lang === 'ar'
              ? 'ليس لديك صلاحية لعرض هذا الطلب.'
              : lang === 'fr'
              ? 'Vous n’êtes pas autorisé à consulter cette demande.'
              : 'You are not authorized to view this service request.'
          );
          return;
        }
        if (status === 404) {
          setError(
            lang === 'ar'
              ? 'الطلب غير موجود.'
              : lang === 'fr'
              ? 'Demande introuvable.'
              : 'Service request not found.'
          );
          return;
        }
        if (status === 400) {
          setError(
            lang === 'ar'
              ? 'معرّف الطلب غير صالح.'
              : lang === 'fr'
              ? 'Identifiant de demande invalide.'
              : 'Invalid service request ID.'
          );
          return;
        }
        setError(
          getErrorMessage(
            err,
            lang === 'ar'
              ? 'تعذر تحميل الطلب حالياً.'
              : lang === 'fr'
              ? 'Impossible de charger la demande.'
              : 'Unable to load request.',
          )
        );
      })
      .finally(() => setLoading(false));
  }, [lang, requestId, router]);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchRequestData();
  }, [fetchRequestData]);

  useEffect(() => {
    if (requestId) {
      fetchRequestData();
    }
  }, [requestId, fetchRequestData]);

  const handleAcceptQuote = async (quoteId: string) => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      router.push(`/${lang}/auth/login?redirect=/${lang}/request/track/${requestId}`);
      return;
    }

    if (
      !confirm(
        lang === 'ar'
          ? 'هل أنت متأكد من قبول هذا العرض والتواصل مع الحرفي؟'
          : lang === 'fr'
          ? 'Accepter ce devis et débloquer les coordonnées ?'
          : 'Accept this quote and reveal contact details?'
      )
    ) {
      return;
    }

    setAcceptingQuoteId(quoteId);
    try {
      const res = await acceptQuote(quoteId, token);
      const revealedPhone = res?.pro?.phoneNumber || res?.proPhone;
      if (revealedPhone) {
        setAcceptedPhone(revealedPhone);
      }
      loadData();
    } catch (err: unknown) {
      alert(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'خطأ في قبول عرض السعر'
            : lang === 'fr'
            ? 'Erreur lors de l’acceptation du devis'
            : 'Error accepting quote',
        )
      );
    } finally {
      setAcceptingQuoteId(null);
    }
  };

  const handleDeclineQuote = async (quoteId: string) => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      router.push(`/${lang}/auth/login?redirect=/${lang}/request/track/${requestId}`);
      return;
    }

    if (!confirm(t.chatDeclineConfirm)) {
      return;
    }

    setDecliningQuoteId(quoteId);
    try {
      await declineQuote(quoteId, token);
      loadData();
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Failed to decline quote'));
    } finally {
      setDecliningQuoteId(null);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    setSubmittingReview(true);
    try {
      await submitReview(
        {
          requestId,
          rating: Number(reviewRating),
          comment: reviewComment || undefined,
        },
        token
      );
      setReviewSuccess(true);
      setTimeout(() => {
        setShowReviewModal(false);
        loadData();
      }, 1500);
    } catch (err: unknown) {
      alert(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'خطأ في إرسال التقييم'
            : lang === 'fr'
            ? 'Erreur lors de l’envoi de l’avis'
            : 'Error submitting review',
        )
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <div className="animate-spin w-10 h-10 border-4 border-primary-container border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-text-secondary text-sm">
          {lang === 'ar'
            ? 'جاري تحميل تفاصيل الطلب...'
            : lang === 'fr'
            ? 'Chargement de la demande...'
            : 'Loading request details...'}
        </p>
      </div>
    );
  }

  if (error || !request) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="p-8 rounded-2xl bg-surface-container-lowest border border-border-subtle shadow-sm flex flex-col items-center">
          <span className="material-symbols-outlined text-[40px] text-error mb-3">error_outline</span>
          <h2 className="text-lg font-bold text-primary">
            {error ||
              (lang === 'ar' ? 'الطلب غير موجود' : lang === 'fr' ? 'Demande introuvable' : 'Request not found')}
          </h2>
          <Link
            href={`/${lang}`}
            className="mt-6 min-h-[44px] px-6 py-2.5 rounded-xl bg-primary-container text-on-primary text-sm font-semibold inline-flex items-center"
          >
            {t.returnHome}
          </Link>
        </div>
      </div>
    );
  }

  const quotes = Array.isArray(request.quotes) ? request.quotes : [];
  const acceptedQuote = quotes.find((q) => q.status === 'ACCEPTED');
  const acceptedChatRoom = acceptedQuote
    ? request.chatRooms?.find((r) => r.proId === acceptedQuote.proId)
    : null;
  const hasQuotes = quotes.length > 0;
  const stepPhase = acceptedQuote ? 3 : hasQuotes ? 2 : 1;

  return (
    <div className="min-h-screen bg-surface-warm text-text-primary pb-28">
      {/* Compact Sticky Header (Stitch 09) */}
      <header className="sticky top-0 md:top-16 z-30 bg-surface-container-lowest shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <button
                type="button"
                aria-label={t.back}
                onClick={() => router.back()}
                className="min-w-[44px] min-h-[44px] -ms-2 flex items-center justify-center rounded-xl text-primary hover:bg-surface-container-low active:scale-95 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined">
                  {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
                </span>
              </button>
              <div className="pt-0.5">
                <h1 className="text-lg font-bold text-primary leading-snug">
                  {formatServiceName(request.service, lang)}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-text-secondary text-xs">
                  <span className="inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-secondary">location_on</span>
                    <span>{formatCommuneName(request.commune, lang)}</span>
                  </span>
                  <span>•</span>
                  <span>{formatUrgency(request.urgency, lang)}</span>
                </div>
              </div>
            </div>

            <span className="mt-1 shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-container text-on-secondary-fixed-variant text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-secondary" />
              <span>{formatStatus(request.status, lang)}</span>
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-5">
        {/* Progress Stepper */}
        <section
          aria-label={lang === 'ar' ? 'حالة الطلب' : 'Request status'}
          className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-border-subtle"
        >
          <div className="flex items-center justify-between">
            {/* Step 1 */}
            <div className="flex flex-col items-center gap-1.5 flex-1">
              <div className="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center">
                <span className="material-symbols-outlined text-[16px]">check</span>
              </div>
              <span className="text-[11px] font-semibold text-secondary text-center">
                {lang === 'ar' ? 'تم الإرسال' : lang === 'fr' ? 'Envoyée' : 'Submitted'}
              </span>
            </div>

            <div className={`h-[2px] flex-1 -mt-5 mx-1 ${stepPhase >= 2 ? 'bg-secondary' : 'bg-border-subtle'}`} />

            {/* Step 2 */}
            <div className="flex flex-col items-center gap-1.5 flex-1">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  stepPhase > 2
                    ? 'bg-secondary text-on-secondary'
                    : stepPhase === 2
                    ? 'bg-primary-container text-on-primary ring-4 ring-primary-fixed'
                    : 'bg-surface-subtle text-text-tertiary border border-border-strong'
                }`}
              >
                {stepPhase > 2 ? <span className="material-symbols-outlined text-[16px]">check</span> : '2'}
              </div>
              <span
                className={`text-[11px] font-semibold text-center ${
                  stepPhase >= 2 ? 'text-primary' : 'text-text-tertiary'
                }`}
              >
                {lang === 'ar' ? 'وصلت العروض' : lang === 'fr' ? 'Devis reçus' : 'Quotes received'}
              </span>
            </div>

            <div className={`h-[2px] flex-1 -mt-5 mx-1 ${stepPhase >= 3 ? 'bg-secondary' : 'bg-border-subtle'}`} />

            {/* Step 3 */}
            <div className="flex flex-col items-center gap-1.5 flex-1">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  stepPhase === 3
                    ? 'bg-primary-container text-on-primary ring-4 ring-primary-fixed'
                    : 'bg-surface-subtle text-text-tertiary border border-border-strong'
                }`}
              >
                3
              </div>
              <span
                className={`text-[11px] font-semibold text-center ${
                  stepPhase === 3 ? 'text-primary' : 'text-text-tertiary'
                }`}
              >
                {lang === 'ar' ? 'اختر الحرفي' : lang === 'fr' ? 'Artisan choisi' : 'Pro selected'}
              </span>
            </div>
          </div>
        </section>

        {/* Privacy & Comparison Hint */}
        <section className="space-y-2.5">
          <div className="bg-surface-tint-teal rounded-xl p-3.5 border border-secondary-fixed flex items-start gap-2.5">
            <span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
              shield_lock
            </span>
            <p className="text-xs sm:text-sm text-on-secondary-fixed leading-relaxed">
              {acceptedQuote
                ? lang === 'ar'
                  ? 'تم قبول العرض وكشف بيانات الاتصال المباشر بينك وبين الحرفي.'
                  : 'Devis accepté. Les coordonnées directes sont maintenant débloquées.'
                : lang === 'ar'
                ? 'يمكنك التفاوض عبر المحادثة (نص، صور، صوت) قبل القبول — رقم الهاتف يبقى مخفياً حتى تقبل أحد العروض.'
                : lang === 'fr'
                ? 'Négociez par chat (texte, photos, audio) avant d’accepter — votre numéro reste masqué jusqu’à acceptation.'
                : 'Negotiate via chat (text, photos, voice) before accepting — phone numbers remain hidden until you accept a quote.'}
            </p>
          </div>

          {!acceptedQuote && hasQuotes && (
            <p className="text-xs text-text-secondary px-1">
              {lang === 'ar'
                ? 'قارن بين السعر، وقت الوصول، وملاحظة الحرفي لاختيار الأنسب.'
                : lang === 'fr'
                ? 'Comparez le prix, le délai et la note de l’artisan.'
                : 'Compare price, arrival time, and artisan notes to choose the best fit.'}
            </p>
          )}
        </section>

        {/* Accepted Contact Reveal Banner */}
        {acceptedQuote && (
          <section className="bg-primary-container text-on-primary rounded-xl p-5 shadow-md space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-secondary-fixed" style={{ fontVariationSettings: "'FILL' 1" }}>
                  check_circle
                </span>
                <span className="text-sm font-bold">
                  {lang === 'ar' ? 'تم اختيار الحرفي' : lang === 'fr' ? 'Artisan sélectionné' : 'Artisan Selected'}
                </span>
              </div>
              <span className="text-base font-bold text-secondary-fixed">
                {Number(acceptedQuote.estimatedPriceMinDzd || 0).toLocaleString()} DZD
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {acceptedPhone && (
                <a
                  href={`tel:${acceptedPhone}`}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-white text-primary-container font-bold text-sm flex items-center justify-center gap-2 hover:bg-sandLight transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">call</span>
                  <span dir="ltr">{acceptedPhone}</span>
                </a>
              )}
              {acceptedChatRoom && currentUserRole === 'CUSTOMER' && (
                <Link
                  href={`/${lang}/chat/${acceptedChatRoom.id}`}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-secondary text-on-secondary font-bold text-sm flex items-center justify-center gap-2 hover:bg-brand-emerald transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">chat</span>
                  <span>{lang === 'ar' ? 'فتح المحادثة' : lang === 'fr' ? 'Ouvrir le chat' : 'Open Chat'}</span>
                </Link>
              )}
            </div>

            {currentUserRole === 'CUSTOMER' &&
              (request.status === 'ASSIGNED' || request.status === 'IN_PROGRESS') && (
                <button
                  type="button"
                  disabled={completingRequest}
                  onClick={async () => {
                    const token = localStorage.getItem('eqdili_token');
                    if (!token) return;
                    setCompletingRequest(true);
                    try {
                      await completeServiceRequest(requestId, token);
                      loadData();
                    } catch (err: unknown) {
                      alert(getErrorMessage(err, 'Error completing request'));
                    } finally {
                      setCompletingRequest(false);
                    }
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-secondary hover:opacity-90 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">task_alt</span>
                  <span>
                    {completingRequest
                      ? '...'
                      : lang === 'ar'
                      ? 'تأكيد إتمام الخدمة'
                      : lang === 'fr'
                      ? 'Marquer la prestation comme terminée'
                      : 'Mark Job as Completed'}
                  </span>
                </button>
              )}

            {currentUserRole === 'CUSTOMER' &&
              request.status === 'COMPLETED' &&
              !reviewSuccess &&
              !request.review && (
                <button
                  type="button"
                  onClick={() => setShowReviewModal(true)}
                  className="w-full min-h-[42px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-amber-star">star</span>
                  <span>{t.writeReview}</span>
                </button>
              )}
          </section>
        )}

        {/* Request Attachments (Photos / Voice Note) */}
        {(request.voiceNoteUrl || (request.photoUrls && request.photoUrls.length > 0) || request.intakeResponses?.details) && (
          <section className="bg-surface-container-lowest rounded-xl p-4 border border-border-subtle space-y-3">
            <h2 className="text-sm font-bold text-primary">
              {lang === 'ar' ? 'تفاصيل الطلب والمرفقات' : lang === 'fr' ? 'Détails & Pièces jointes' : 'Details & Attachments'}
            </h2>
            {request.intakeResponses?.details && (
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {request.intakeResponses.details}
              </p>
            )}
            {request.voiceNoteUrl && (
              <audio controls src={getFileUrl(request.voiceNoteUrl)} className="w-full h-10" />
            )}
            {Array.isArray(request.photoUrls) && request.photoUrls.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {request.photoUrls.map((url: string, idx: number) => (
                  <a
                    key={idx}
                    href={getFileUrl(url)}
                    target="_blank"
                    rel="noreferrer"
                    className="relative h-24 rounded-lg overflow-hidden border border-border-subtle block"
                  >
                    <Image src={getFileUrl(url)} alt={`req-${idx}`} fill sizes="200px" unoptimized className="object-cover" />
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Stacked Quote Cards */}
        <section aria-label={t.quotesReceived} className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-primary">
              {t.quotesReceived} ({quotes.length})
            </h2>
          </div>

          {quotes.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl p-8 border border-border-subtle text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-[24px]">hourglass_top</span>
              </div>
              <h3 className="text-base font-bold text-primary">{t.waitingForQuotes}</h3>
              <p className="text-xs sm:text-sm text-text-secondary max-w-sm mx-auto">
                {lang === 'ar'
                  ? 'تم توجيه طلبك للحرفيين الموثوقين القريبين منك. ستصلك العروض فور إرسالها.'
                  : 'Votre demande a été envoyée aux artisans vérifiés proches. Les devis arrivent bientôt.'}
              </p>
            </div>
          ) : (
            quotes.map((quote) => {
              const isAccepted = quote.status === 'ACCEPTED';
              const isDeclined = quote.status === 'DECLINED' || quote.status === 'WITHDRAWN';
              const quoteChatRoom = request.chatRooms?.find((r) => r.proId === quote.proId) || null;
              const artisanName =
                quote.pro?.businessName ||
                quote.pro?.user?.fullName ||
                (lang === 'ar' ? 'حرفي معتمد' : 'Artisan vérifié');

              return (
                <article
                  key={quote.id}
                  className={`bg-surface-container-lowest rounded-xl p-4 sm:p-5 border shadow-sm space-y-3 transition-all ${
                    isAccepted
                      ? 'border-secondary ring-2 ring-secondary/30'
                      : isDeclined
                      ? 'border-border-subtle opacity-80'
                      : 'border-border-subtle'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-primary">{artisanName}</h3>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-bg text-on-tertiary-fixed-variant text-[11px] font-semibold">
                          <span
                            className="material-symbols-outlined text-[14px] text-amber-star"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            verified
                          </span>
                          <span>{lang === 'ar' ? 'حرفي موثق' : t.verified}</span>
                        </span>
                        {isDeclined && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-error-container text-on-error-container text-[11px] font-semibold">
                            {t.chatOfferDeclinedBadge}
                          </span>
                        )}
                        {(quote.pro?.ratingAvg ?? 0) > 0 && (
                          <span className="text-xs font-semibold text-text-secondary">
                            ★ {Number(quote.pro?.ratingAvg ?? 0).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-end shrink-0">
                      <span className="text-xl font-bold text-primary-container">
                        {Number(quote.estimatedPriceMinDzd || 0).toLocaleString()} {lang === 'ar' ? 'دج' : 'DZD'}
                      </span>
                    </div>
                  </div>

                  {quote.message && (
                    <p className="text-sm text-on-surface-variant leading-relaxed bg-surface-warm rounded-lg p-3">
                      {quote.message}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isAccepted ? (
                      acceptedChatRoom && currentUserRole === 'CUSTOMER' ? (
                        <Link
                          href={`/${lang}/chat/${acceptedChatRoom.id}`}
                          className="w-full min-h-[48px] rounded-lg bg-secondary text-on-secondary text-sm font-semibold flex items-center justify-center gap-2"
                        >
                          <span className="material-symbols-outlined text-[20px]">check_circle</span>
                          <span>
                            {lang === 'ar'
                              ? `تم اختيار عرض ${artisanName} • محادثة`
                              : `${artisanName} • Chat`}
                          </span>
                        </Link>
                      ) : (
                        <div className="w-full min-h-[48px] rounded-lg bg-secondary/15 text-secondary text-sm font-semibold flex items-center justify-center gap-2">
                          <span className="material-symbols-outlined text-[20px]">check_circle</span>
                          <span>{artisanName} • {t.chosenQuote}</span>
                        </div>
                      )
                    ) : (
                      <>
                        {quoteChatRoom && currentUserRole === 'CUSTOMER' && (
                          <Link
                            href={`/${lang}/chat/${quoteChatRoom.id}`}
                            className="min-h-[46px] px-4 rounded-lg border-[1.5px] border-primary-container text-primary-container hover:bg-surface-tint-teal text-sm font-semibold flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-[18px]">chat</span>
                            <span>{t.chat}</span>
                          </Link>
                        )}
                        {!acceptedQuote && !isDeclined && currentUserRole === 'CUSTOMER' && (
                          <>
                            <button
                              type="button"
                              disabled={decliningQuoteId === quote.id}
                              onClick={() => handleDeclineQuote(quote.id)}
                              className="min-h-[46px] px-4 rounded-lg border border-error/40 text-error hover:bg-error-container/40 text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                            >
                              <span>
                                {decliningQuoteId === quote.id ? '...' : t.chatDeclineOffer}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={acceptingQuoteId === quote.id}
                              onClick={() => handleAcceptQuote(quote.id)}
                              className="flex-1 min-w-[140px] min-h-[46px] rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                            >
                              <span>
                                {acceptingQuoteId === quote.id
                                  ? t.loading
                                  : lang === 'ar'
                                  ? 'اقبل العرض'
                                  : lang === 'fr'
                                  ? 'Accepter le devis'
                                  : 'Accept Quote'}
                              </span>
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      {/* Sticky Bottom Note (Stitch 09) */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border-t border-border-subtle shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-start gap-2.5">
          <span className="material-symbols-outlined text-guarantee-blue text-[20px] shrink-0 mt-0.5">
            info
          </span>
          <p className="text-xs text-text-secondary leading-relaxed">
            {lang === 'ar'
              ? 'عند قبول العرض يظهر رقم الهاتف للتواصل المباشر، والدفع يتم نقداً مباشرة مع الحرفي.'
              : lang === 'fr'
              ? 'Une fois le devis accepté, le numéro est dévoilé et le paiement s’effectue en espèces avec l’artisan.'
              : 'Once accepted, direct phone numbers are revealed and payment is made in cash directly to the artisan.'}
          </p>
        </div>
      </footer>

      {/* Review Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-forest-dark/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest rounded-2xl max-w-md w-full p-6 elevation-3 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-primary">{t.writeReview}</h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="w-9 h-9 rounded-lg hover:bg-surface-subtle flex items-center justify-center text-text-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {reviewSuccess ? (
              <div className="p-6 text-center space-y-2">
                <span className="material-symbols-outlined text-[40px] text-secondary">check_circle</span>
                <p className="text-sm font-bold text-primary">
                  {lang === 'ar' ? 'شكراً لتقييمك!' : 'Merci pour votre avis !'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-4">
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 cursor-pointer"
                    >
                      <span
                        className={`material-symbols-outlined text-[32px] ${
                          star <= reviewRating ? 'text-amber-star' : 'text-border-strong'
                        }`}
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        star
                      </span>
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={lang === 'ar' ? 'أضف تعليقك حول الخدمة...' : 'Votre commentaire...'}
                  className="w-full rounded-xl border border-border-strong p-3 text-sm outline-none focus:border-primary-container"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full min-h-[48px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-sm cursor-pointer disabled:opacity-50"
                >
                  {submittingReview ? t.loading : lang === 'ar' ? 'إرسال التقييم' : 'Envoyer'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RequestTrackPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'ADMIN']}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <RequestDetailsContent />
      </Suspense>
    </RoleGuard>
  );
}
