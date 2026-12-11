'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatWilayaName,
  formatStatus,
  formatUrgency,
  formatQuestionTitle,
  formatQuestionOption,
} from '@/lib/translations';
import { fetchRequestDetails, acceptQuote, submitReview, getFileUrl } from '@/lib/api';
import {
  Clock,
  MapPin,
  CheckCircle,
  Phone,
  MessageSquare,
  ShieldCheck,
  Star,
  Coins,
  Send,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  User,
  Wrench,
  Camera,
  Mic,
  Award,
} from 'lucide-react';

function RequestDetailsContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const requestId = params?.id as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang];

  const [request, setRequest] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quote Acceptance State
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [acceptedPhone, setAcceptedPhone] = useState<string | null>(null);

  // Review Dialog State
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const loadData = () => {
    const token = localStorage.getItem('eqdili_token') || undefined;
    setLoading(true);
    fetchRequestDetails(requestId, token)
      .then((data) => {
        setRequest(data);
        const accepted = data.quotes?.find((q: any) => q.status === 'ACCEPTED');
        if (accepted && accepted.pro?.user?.phoneNumber) {
          setAcceptedPhone(accepted.pro.user.phoneNumber);
        }
      })
      .catch((err) => {
        console.error(err);
        setError(err.message || (lang === 'ar' ? 'تعذر تحميل الطلب' : lang === 'fr' ? 'Impossible de charger la demande' : 'Unable to load request'));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (requestId) {
      loadData();
    }
  }, [requestId]);

  const handleAcceptQuote = async (quoteId: string) => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      alert(lang === 'ar' ? 'يرجى تسجيل الدخول لقبول عرض السعر' : lang === 'fr' ? 'Veuillez vous connecter pour accepter le devis' : 'Please log in to accept the quote');
      return;
    }

    if (!confirm(lang === 'ar' ? 'هل أنت متأكد من قبول هذا العرض والتواصل مع الحرفي؟' : lang === 'fr' ? 'Accepter ce devis et débloquer les coordonnées ?' : 'Accept this quote and reveal contact details?')) {
      return;
    }

    setAcceptingQuoteId(quoteId);
    try {
      const res = await acceptQuote(quoteId, token);
      if (res?.proPhone) {
        setAcceptedPhone(res.proPhone);
      }
      loadData();
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ في قبول عرض السعر' : lang === 'fr' ? 'Erreur lors de l’acceptation du devis' : 'Error accepting quote'));
    } finally {
      setAcceptingQuoteId(null);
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
        token,
      );
      setReviewSuccess(true);
      setTimeout(() => {
        setShowReviewModal(false);
        loadData();
      }, 1500);
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ في إرسال التقييم' : lang === 'fr' ? 'Erreur lors de l’envoi de l’avis' : 'Error submitting review'));
    } finally {
      setSubmittingReview(false);
    }
  };

  const Arrow = ChevronLeft;

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <div className="animate-spin w-10 h-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-text-secondary text-xs">{lang === 'ar' ? 'جاري تحميل تفاصيل الطلب...' : lang === 'fr' ? 'Chargement de la demande...' : 'Loading request details...'}</p>
      </div>
    );
  }

  if (error || !request) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="p-8 rounded-3xl bg-white border border-border-subtle shadow-sm flex flex-col items-center">
          <AlertCircle className="w-10 h-10 text-red-500 mb-3" />
          <h2 className="text-lg font-bold text-primary">{error || (lang === 'ar' ? 'الطلب غير موجود' : lang === 'fr' ? 'Demande introuvable' : 'Request not found')}</h2>
          <Link
            href={`/${lang}`}
            className="mt-6 px-6 py-2.5 rounded-full bg-primary-container text-white text-xs font-bold"
          >
            {t.returnHome}
          </Link>
        </div>
      </div>
    );
  }

  const quotes = request.quotes || [];
  const acceptedQuote = quotes.find((q: any) => q.status === 'ACCEPTED');
  const isCompleted = request.status === 'COMPLETED' || request.status === 'ASSIGNED';
  const hasReviewed = !!request.review;

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-10">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between mb-6">
        <Link
          href={`/${lang}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors"
        >
          <Arrow className="w-4 h-4" />
          <span>{t.home}</span>
        </Link>
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
          request.status === 'OPEN' ? 'bg-amber-100 text-amber-800' :
          request.status === 'QUOTED' ? 'bg-blue-100 text-blue-800' :
          request.status === 'ASSIGNED' ? 'bg-secondary text-white' : 'bg-green-100 text-green-800'
        }`}>
          {formatStatus(request.status, lang)}
        </span>
      </div>

      {/* Request Header Summary */}
      <div className="p-6 md:p-8 rounded-3xl bg-white border border-border-subtle shadow-sm mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-6 mb-6">
          <div>
            <span className="text-[11px] font-bold text-secondary uppercase tracking-wider">
              {(lang === 'ar' ? request.service?.category?.nameAr : request.service?.category?.nameFr) || (lang === 'ar' ? 'خدمات منزلية' : 'Dépannage')}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-primary mt-1">
              {formatServiceName(request.service, lang)}
            </h1>
            <div className="flex items-center gap-2 text-xs text-text-secondary mt-2">
              <MapPin className="w-4 h-4 text-secondary" />
              <span>{formatCommuneName(request.commune, lang)} ({formatWilayaName(request.wilaya, lang) || 'Biskra 07'})</span>
              <span>•</span>
              <span className="font-mono text-text-tertiary">{t.orderNumber} {request.id.slice(0, 8)}</span>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1">
            <span className="text-[11px] text-text-tertiary font-bold uppercase">{t.urgencyLabel}</span>
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
              request.urgency === 'EMERGENCY' ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-surface-warm text-text-secondary'
            }`}>
              {formatUrgency(request.urgency, lang)}
            </span>
          </div>
        </div>

        {/* Breakdown Photos */}
        {request.photoUrls && request.photoUrls.length > 0 && (
          <div className="mb-6">
            <h3 className="text-xs font-bold text-text-secondary uppercase mb-2 flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-secondary" />
              <span>{lang === 'ar' ? 'صور العطل المرفقة' : lang === 'fr' ? 'Photos de la panne' : 'Attached issue photos'}</span>
            </h3>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {request.photoUrls.map((pUrl: string, idx: number) => (
                <img
                  key={idx}
                  src={getFileUrl(pUrl)}
                  alt="Panne"
                  className="w-24 h-24 rounded-2xl object-cover border border-border-strong shrink-0"
                />
              ))}
            </div>
          </div>
        )}

        {/* Voice Note Player */}
        {request.voiceNoteUrl && (
          <div className="p-3.5 rounded-2xl bg-surface-tint-teal border border-secondary-container flex items-center gap-3 mb-6">
            <Mic className="w-5 h-5 text-secondary shrink-0" />
            <div className="flex flex-col flex-1">
              <span className="text-xs font-bold text-secondary mb-1">
                {lang === 'ar' ? 'التسجيل الصوتي للزبون (الدارجة)' : lang === 'fr' ? 'Mémo vocal client (Darija)' : 'Customer voice note (Darija)'}
              </span>
              <audio src={getFileUrl(request.voiceNoteUrl)} controls className="h-8 w-full" />
            </div>
          </div>
        )}

        {/* Dynamic Questionnaire Responses */}
        {request.intakeResponses && (
          <div className="p-4 rounded-2xl bg-surface-warm border border-border-subtle text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.keys(request.intakeResponses).map((key) => (
              <div key={key} className="flex justify-between items-center gap-2">
                <span className="text-text-tertiary font-medium">
                  {formatQuestionTitle(request.service?.intakeSchema?.properties?.[key] || null, key, lang)}:
                </span>
                <span className="font-bold text-text-primary">
                  {formatQuestionOption(key, request.intakeResponses[key], lang)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* REVEALED PHONE BANNER IF ACCEPTED */}
      {acceptedPhone && (
        <div className="p-6 md:p-8 rounded-3xl bg-secondary text-white shadow-xl mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shrink-0">
              <Phone className="w-7 h-7" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-secondary-fixed">
                {lang === 'ar' ? 'تم قبول العرض وكشف جهة الاتصال' : lang === 'fr' ? 'Artisan Assigné — Contact Débloqué' : 'Assigned Artisan — Contact Revealed'}
              </span>
              <h2 className="text-2xl font-black mt-0.5 font-mono">
                {acceptedPhone}
              </h2>
              <p className="text-xs text-white/80 mt-1">
                {acceptedQuote?.pro?.businessName} {lang === 'ar' ? 'في انتظار اتصالكم لتحديد موعد التدخل.' : lang === 'fr' ? 'est à votre écoute pour intervenir.' : 'is ready for your call to arrange the intervention.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <a
              href={`tel:${acceptedPhone}`}
              className="flex-1 sm:flex-initial px-6 py-3 rounded-full bg-white text-secondary font-bold text-xs hover:bg-surface-tint-teal transition-all text-center flex items-center justify-center gap-2 shadow-sm"
            >
              <Phone className="w-4 h-4" />
              <span>{lang === 'ar' ? 'اتصال هاتفي' : lang === 'fr' ? 'Appeler l’artisan' : 'Call Artisan'}</span>
            </a>
            {request.chatRoom && (
              <Link
                href={`/${lang}/chat/${request.chatRoom.id}`}
                className="flex-1 sm:flex-initial px-5 py-3 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold text-xs transition-all text-center flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{t.chat}</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* QUOTES LIST SECTION */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-primary flex items-center gap-2">
            <span>{lang === 'ar' ? 'عروض الأسعار المستلمة' : lang === 'fr' ? 'Devis reçus' : 'Received Quotes'}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle font-mono text-xs font-bold text-text-secondary">
              {quotes.length} / 4
            </span>
          </h2>
        </div>

        {quotes.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-3xl border border-border-subtle">
            <Clock className="w-10 h-10 text-text-tertiary mx-auto mb-2" />
            <h3 className="text-sm font-bold text-primary">
              {lang === 'ar' ? 'في انتظار عروض الحرفيين المعتمدين...' : lang === 'fr' ? 'En attente de devis d’artisans qualifiés...' : 'Waiting for quotes from verified artisans...'}
            </h3>
            <p className="text-xs text-text-secondary mt-1 max-w-md mx-auto">
              {lang === 'ar'
                ? 'تم إرسال طلبكم للحرفيين المتواجدين في نطاقكم الجغرافي. ستتلقون إشعاراً فور وصول أول عرض سعر.'
                : lang === 'fr'
                ? 'Votre demande a été transmise aux artisans qualifiés à proximité. Vous serez notifié dès réception d’un devis.'
                : 'Your request was dispatched to nearby qualified artisans. You will be notified as soon as a quote is received.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {quotes.map((q: any) => {
              const isAccepted = q.status === 'ACCEPTED';
              const isOtherAccepted = acceptedQuote && !isAccepted;

              return (
                <div
                  key={q.id}
                  className={`p-6 rounded-3xl bg-white border transition-all ${
                    isAccepted
                      ? 'border-secondary ring-2 ring-secondary/20 shadow-md'
                      : isOtherAccepted
                      ? 'opacity-60 border-border-subtle'
                      : 'border-border-subtle hover:border-secondary shadow-sm'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-surface-warm flex items-center justify-center font-bold text-secondary">
                        <Wrench className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold text-primary">{q.pro?.businessName}</h4>
                          <span className="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed text-[10px] font-bold flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{t.verifiedBadge}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-text-secondary mt-0.5">
                          <div className="flex items-center gap-1 text-amber-500 font-bold">
                            <Star className="w-3.5 h-3.5 fill-amber-500" />
                            <span>{q.pro?.ratingAvg?.toFixed(1) || '5.0'}</span>
                          </div>
                          <span>•</span>
                          <span>{q.pro?.completedJobsCount || 0} {lang === 'ar' ? 'تدخل ناجح' : lang === 'fr' ? 'interventions réussies' : 'completed jobs'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:items-end">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black text-primary font-mono">{q.estimatedPriceMinDzd}</span>
                        <span className="text-xs font-bold text-text-secondary">{t.dzdCurrency}</span>
                      </div>
                      <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'سعر تقديري أولي' : lang === 'fr' ? 'Estimation indicative' : 'Indicative estimate'}</span>
                    </div>
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed p-3.5 rounded-2xl bg-surface-subtle mb-4">
                    {q.message}
                  </p>

                  <div className="flex items-center justify-between pt-3 border-t border-border-subtle">
                    <span className="text-xs text-text-tertiary font-mono">
                      {new Date(q.createdAt).toLocaleDateString()}
                    </span>

                    {isAccepted ? (
                      <span className="px-4 py-2 rounded-full bg-secondary text-white text-xs font-bold flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'العرض المقبول' : lang === 'fr' ? 'Devis Choisi' : 'Selected Quote'}</span>
                      </span>
                    ) : isOtherAccepted ? (
                      <span className="text-xs text-text-tertiary">{lang === 'ar' ? 'عرض غير مقبول' : lang === 'fr' ? 'Non retenu' : 'Not retained'}</span>
                    ) : (
                      <button
                        type="button"
                        disabled={acceptingQuoteId === q.id}
                        onClick={() => handleAcceptQuote(q.id)}
                        className="px-5 py-2.5 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
                      >
                        {acceptingQuoteId === q.id ? (
                          <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                        ) : (
                          <>
                            <CheckCircle className="w-4 h-4" />
                            <span>{lang === 'ar' ? 'قبول العرض وكشف الهاتف' : lang === 'fr' ? 'Accepter & Révéler le Contact' : 'Accept & Reveal Contact'}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CLOSED-LOOP REVIEW SECTION */}
      {isCompleted && (
        <div className="p-6 md:p-8 rounded-3xl bg-surface-warm border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-secondary" />
              <h3 className="text-base font-bold text-primary">
                {lang === 'ar' ? 'تقييم خدمة الحرفي' : lang === 'fr' ? 'Avis sur la prestation' : 'Service Review'}
              </h3>
            </div>
            <p className="text-xs text-text-secondary mt-1">
              {hasReviewed
                ? (lang === 'ar' ? 'شكراً لك! تم تسجيل تقييمك بنجاح.' : lang === 'fr' ? 'Merci ! Votre avis a été enregistré.' : 'Thank you! Your review has been recorded.')
                : (lang === 'ar' ? 'بعد إتمام الخدمة، ساعد المجتمع بمشاركة رأيك وتقييم أداء الحرفي.' : lang === 'fr' ? 'L’intervention est terminée ? Laissez une note et un avis pour valoriser le travail bien fait.' : 'Intervention completed? Leave a rating and review to support great work.')}
            </p>
          </div>

          {!hasReviewed && (
            <button
              type="button"
              onClick={() => setShowReviewModal(true)}
              className="px-5 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Star className="w-4 h-4 fill-white" />
              <span>{lang === 'ar' ? 'كتابة تقييم' : lang === 'fr' ? 'Laisser un avis' : 'Leave a review'}</span>
            </button>
          )}
        </div>
      )}

      {/* Review Modal Dialog */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-border-subtle flex flex-col gap-5">
            <h3 className="text-lg font-bold text-primary">
              {lang === 'ar' ? 'تقييم الحرفي' : lang === 'fr' ? 'Évaluer la prestation' : 'Rate the artisan'}
            </h3>

            {reviewSuccess ? (
              <div className="p-4 rounded-2xl bg-green-50 text-green-700 text-xs flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-600" />
                <span>{lang === 'ar' ? 'تم إرسال تقييمك بنجاح! شكراً لك.' : lang === 'fr' ? 'Avis transmis avec succès ! Merci.' : 'Review submitted successfully! Thank you.'}</span>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="flex flex-col gap-4">
                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                    {lang === 'ar' ? 'التقييم العام' : lang === 'fr' ? 'Note' : 'Rating'}
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setReviewRating(s)}
                        className="p-2 rounded-xl hover:bg-surface-subtle transition-colors cursor-pointer"
                      >
                        <Star className={`w-6 h-6 ${s <= reviewRating ? 'fill-amber-500 text-amber-500' : 'text-gray-300'}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                    {lang === 'ar' ? 'تعليقك (اختياري)' : lang === 'fr' ? 'Commentaire (optionnel)' : 'Comments (optional)'}
                  </label>
                  <textarea
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: في الوقت المحدد، عمل متقن وسعر محترم.' : lang === 'fr' ? 'Ex: Ponctuel, travail très soigné et prix respecté.' : 'e.g. Punctual, very tidy work, and honest pricing.'}
                    className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary resize-none"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowReviewModal(false)}
                    className="flex-1 py-3 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="flex-1 py-3 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    {submittingReview ? '...' : (lang === 'ar' ? 'إرسال التقييم' : lang === 'fr' ? 'Envoyer' : 'Submit')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RequestDetailsPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <RequestDetailsContent />
    </Suspense>
  );
}
