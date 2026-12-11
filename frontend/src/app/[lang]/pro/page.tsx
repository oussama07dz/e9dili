'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatUrgency,
  formatQuestionTitle,
  formatQuestionOption,
  formatWilayaName,
} from '@/lib/translations';
import { fetchProLeads, submitQuote, fetchKycStatus, submitKyc, uploadFile, fetchProProfile, getFileUrl } from '@/lib/api';
import {
  Wrench,
  Wallet,
  MapPin,
  Clock,
  Mic,
  ShieldCheck,
  Send,
  AlertCircle,
  CheckCircle,
  Coins,
  MessageSquare,
  Lock,
  ChevronRight,
  X,
  Sliders,
  FileCheck,
  Upload,
} from 'lucide-react';

function ProPortalContent() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang];

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [proProfile, setProProfile] = useState<any | null>(null);
  const [kycInfo, setKycInfo] = useState<any | null>(null);

  // Quote Dialog State
  const [selectedLead, setSelectedLead] = useState<any | null>(null);
  const [quotePrice, setQuotePrice] = useState<number>(2500);
  const [quoteDuration, setQuoteDuration] = useState<string>('2 heures');
  const [quoteNote, setQuoteNote] = useState<string>('');
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const quoteDialogRef = useRef<HTMLDialogElement>(null);

  // KYC Modal State
  const [kycDialogOpen, setKycDialogOpen] = useState(false);
  const [ninNumber, setNinNumber] = useState('');
  const [cniFrontFile, setCniFrontFile] = useState<File | null>(null);
  const [cniBackFile, setCniBackFile] = useState<File | null>(null);
  const [artisanCardFile, setArtisanCardFile] = useState<File | null>(null);
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);
  const [kycSuccessMsg, setKycSuccessMsg] = useState<string | null>(null);
  const kycDialogRef = useRef<HTMLDialogElement>(null);

  const loadProfileAndKyc = () => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      fetchProProfile(token)
        .then((data) => setProProfile(data))
        .catch((err) => console.error(err));

      fetchKycStatus(token)
        .then((data) => setKycInfo(data))
        .catch((err) => console.error(err));
    }
  };

  const loadLeads = () => {
    setLoading(true);
    const token = localStorage.getItem('eqdili_token') || undefined;
    fetchProLeads(token)
      .then((data) => {
        if (Array.isArray(data)) {
          setLeads(data);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProfileAndKyc();
    loadLeads();
  }, []);

  const openQuoteModal = (lead: any) => {
    setSelectedLead(lead);
    setQuoteError(null);
    setQuoteSuccessMsg(null);
    setQuotePrice(lead.estimatedPrice || 2500);
    if (quoteDialogRef.current && !quoteDialogRef.current.open) {
      quoteDialogRef.current.showModal();
    }
  };

  const closeQuoteModal = () => {
    setSelectedLead(null);
    if (quoteDialogRef.current && quoteDialogRef.current.open) {
      quoteDialogRef.current.close();
    }
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;

    setQuoteError(null);
    setQuoteSubmitting(true);

    try {
      const token = localStorage.getItem('eqdili_token') || '';
      const payload = {
        requestId: selectedLead.id,
        estimatedPriceMinDzd: Number(quotePrice),
        message: quoteNote ? `${quoteNote} (Délai estimé: ${quoteDuration})` : `Disponible avec équipement complet. Délai: ${quoteDuration}.`,
      };

      await submitQuote(payload, token);
      setQuoteSuccessMsg(t.quoteSubmittedSuccess);
      loadLeads();
      loadProfileAndKyc();
      setTimeout(() => {
        closeQuoteModal();
      }, 1500);
    } catch (err: any) {
      setQuoteError(err.message || (lang === 'ar' ? 'خطأ في إرسال عرض السعر' : lang === 'fr' ? 'Erreur lors de l’envoi du devis' : 'Error sending quote'));
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const openKycModal = () => {
    setKycError(null);
    setKycSuccessMsg(null);
    setKycDialogOpen(true);
    if (kycDialogRef.current && !kycDialogRef.current.open) {
      kycDialogRef.current.showModal();
    }
  };

  const closeKycModal = () => {
    setKycDialogOpen(false);
    if (kycDialogRef.current && kycDialogRef.current.open) {
      kycDialogRef.current.close();
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycError(null);

    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setKycError(lang === 'ar' ? 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً.' : lang === 'fr' ? 'Session expirée, veuillez vous reconnecter.' : 'Session expired, please log in again.');
      return;
    }

    if (!cniFrontFile || !cniBackFile) {
      setKycError(lang === 'ar' ? 'يرجى رفع وجه وظهر بطاقة التعريف' : lang === 'fr' ? 'Veuillez téléverser le recto et le verso de la CNI' : 'Please upload front and back of your ID card');
      return;
    }

    setKycSubmitting(true);
    try {
      // 1. Upload front & back CNI images
      const [frontRes, backRes] = await Promise.all([
        uploadFile(cniFrontFile, 'document'),
        uploadFile(cniBackFile, 'document'),
      ]);

      let artisanCardUrl: string | undefined = undefined;
      if (artisanCardFile) {
        const artisanRes = await uploadFile(artisanCardFile, 'document');
        artisanCardUrl = artisanRes.url;
      }

      // 2. Submit KYC verification
      await submitKyc(
        {
          ninNumber: ninNumber.trim(),
          idCardFrontUrl: frontRes.url,
          idCardBackUrl: backRes.url,
          artisanCardUrl,
        },
        token,
      );

      setKycSuccessMsg(
        lang === 'ar'
          ? 'تم إرسال وثائق التوثيق بنجاح! سيتم مراجعتها من قبل الإدارة في أقرب وقت.'
          : lang === 'fr'
          ? 'Dossier KYC transmis avec succès ! Validation administrative sous peu.'
          : 'KYC documents submitted successfully! Admin review in progress.',
      );
      loadProfileAndKyc();
      setTimeout(() => {
        closeKycModal();
      }, 2000);
    } catch (err: any) {
      setKycError(err.message || (lang === 'ar' ? 'خطأ في إرسال وثائق التوثيق' : lang === 'fr' ? 'Erreur lors de la soumission KYC' : 'Error submitting KYC documents'));
    } finally {
      setKycSubmitting(false);
    }
  };

  const kycStatus = kycInfo?.kycStatus || proProfile?.kycStatus || 'UNSUBMITTED';
  const walletCredits = proProfile?.walletBalanceCredits ?? 90;
  const coverageRadius = proProfile?.coverageRadiusKm || 15;
  const businessName = proProfile?.businessName || (lang === 'ar' ? 'الحرفي المحترف' : lang === 'fr' ? 'Artisan Professionnel' : 'Professional Artisan');

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-10">
      {/* Top Pro Banner / Wallet Summary */}
      <div className="p-6 md:p-8 rounded-3xl bg-forest-dark text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-8">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center text-white shadow-md">
            <Wrench className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black">
                {businessName}
              </h1>
              {kycStatus === 'APPROVED' && (
                <span className="px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed text-xs font-bold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>KYC {lang === 'ar' ? 'معتمد' : lang === 'fr' ? 'Vérifié' : 'Verified'}</span>
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-surface-subtle/80 mt-1">
              {proProfile?.wilaya
                ? `${formatWilayaName(proProfile.wilaya, lang)}${proProfile.commune ? ` (${formatCommuneName(proProfile.commune, lang)})` : ''} — `
                : proProfile?.wilayaCode
                ? `${lang === 'ar' ? 'الولاية' : 'Wilaya'} ${proProfile.wilayaCode} — `
                : ''}
              {lang === 'ar' ? `نطاق التغطية: ${coverageRadius} كم` : `Rayon de couverture : ${coverageRadius} km`}
            </p>
          </div>
        </div>

        {/* Action pills & Wallet */}
        <div className="flex flex-wrap items-center gap-3 self-stretch md:self-auto justify-between md:justify-end bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
          <div className="flex items-center gap-2.5">
            <Coins className="w-6 h-6 text-amber-star" />
            <div>
              <p className="text-[11px] text-surface-subtle">{t.walletBalance}</p>
              <p className="text-lg font-black text-white font-mono">{walletCredits} {t.points}</p>
            </div>
          </div>
          <Link
            href={`/${lang}/pro/wallet`}
            className="px-4 py-2 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>{t.rechargeWallet}</span>
          </Link>
          <Link
            href={`/${lang}/pro/profile`}
            className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'الإعدادات والنطاق' : lang === 'fr' ? 'Rayon & Profil' : 'Radius & Profile'}</span>
          </Link>
        </div>
      </div>

      {/* Onboarding Profile Setup Banner if proProfile is missing or unconfigured */}
      {(!proProfile || !proProfile.wilayaCode || !proProfile.communeId) && (
        <div className="mb-8 p-5 rounded-3xl bg-secondary/10 border-2 border-secondary/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-secondary text-white flex items-center justify-center shrink-0 mt-0.5">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-primary">
                {lang === 'ar'
                  ? 'مرحباً بك في فضاء الحرفيين! يرجى إكمال إعداد ملفك المهني'
                  : lang === 'fr'
                  ? 'Bienvenue sur votre espace Pro ! Veuillez configurer votre profil'
                  : 'Welcome to your Pro Portal! Please configure your profile'}
              </h3>
              <p className="text-xs text-text-secondary mt-1">
                {lang === 'ar'
                  ? 'حدد ولايتك (من بين 58 ولاية) وبلديتك والخدمات التي تقدمها لتتمكن من تلقي ومطابقة طلبات الزبائن القريبة منك.'
                  : lang === 'fr'
                  ? 'Définissez votre wilaya, commune et métier pour commencer à recevoir les demandes de dépannage de votre secteur.'
                  : 'Specify your province, municipality, and trades so you can receive and bid on matching customer requests.'}
              </p>
            </div>
          </div>
          <Link
            href={`/${lang}/pro/profile`}
            className="px-5 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold shrink-0 transition-all shadow-md flex items-center gap-2"
          >
            <Sliders className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إعداد ملف الحرفي الآن ←' : lang === 'fr' ? 'Configurer mon profil →' : 'Set Up Profile Now →'}</span>
          </Link>
        </div>
      )}

      {/* KYC Alert Banner if not APPROVED */}
      {kycStatus === 'UNSUBMITTED' && (
        <div className="mb-8 p-5 rounded-3xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">
                {lang === 'ar' ? 'توثيق الهوية (KYC) مطلوب لتلقي طلبات الزبائن' : lang === 'fr' ? 'Vérification d’identité (KYC) requise' : 'Identity Verification (KYC) Required'}
              </h3>
              <p className="text-xs text-amber-700 mt-0.5">
                {lang === 'ar'
                  ? 'وفقاً لسياسة الأمان، لا يمكن إرسال عروض الأسعار إلا للحرفيين المعتمدين ببطاقة التعريف الوطنية البيومترية.'
                  : lang === 'fr'
                  ? 'Téléversez votre carte nationale biométrique pour valider votre compte et postuler aux leads.'
                  : 'Upload your biometric national ID card to verify your account and bid on leads.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openKycModal}
            className="px-5 py-2.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <FileCheck className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إرسال وثائق الهوية الآن' : lang === 'fr' ? 'Vérifier mon identité' : 'Verify Identity Now'}</span>
          </button>
        </div>
      )}

      {kycStatus === 'PENDING' && (
        <div className="mb-8 p-5 rounded-3xl bg-blue-50 border border-blue-200 flex items-center gap-3">
          <Clock className="w-5 h-5 text-blue-600 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-blue-900">
              {lang === 'ar' ? 'وثائق الهوية قيد المراجعة الإدارية' : lang === 'fr' ? 'Dossier KYC en cours de validation' : 'KYC Documents Pending Admin Review'}
            </h3>
            <p className="text-xs text-blue-700 mt-0.5">
              {lang === 'ar'
                ? 'فريق العمل يقوم بمراجعة بطاقة التعريف الوطنية الخاصة بك (عادة أقل من ساعتين).'
                : lang === 'fr'
                ? 'Nos administrateurs vérifient vos documents biométriques sous 2 heures ouvrées.'
                : 'Our team is reviewing your biometric ID documents (usually within 2 hours).'}
            </p>
          </div>
        </div>
      )}

      {kycStatus === 'REJECTED' && (
        <div className="mb-8 p-5 rounded-3xl bg-red-50 border border-red-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-red-900">
                {lang === 'ar' ? 'تم رفض وثائق التوثيق السابقة' : lang === 'fr' ? 'Dossier KYC refusé' : 'KYC Submission Rejected'}
              </h3>
              <p className="text-xs text-red-700 mt-0.5">
                {kycInfo?.kycRejectionReason || (lang === 'ar' ? 'يرجى إعادة رفع صور واضحة لبطاقة التعريف' : lang === 'fr' ? 'Veuillez retransmettre des photos lisibles.' : 'Please re-upload clear photos of your ID card.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openKycModal}
            className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إعادة الإرسال' : lang === 'fr' ? 'Retransmettre' : 'Resubmit'}</span>
          </button>
        </div>
      )}

      {/* Leads Feed Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl md:text-2xl font-extrabold text-primary">
            {t.proLeadsTitle}
          </h2>
          <p className="text-xs md:text-sm text-text-secondary mt-1">
            {t.proLeadsSub}
          </p>
        </div>
        <button
          type="button"
          onClick={loadLeads}
          className="text-xs font-bold text-secondary hover:underline cursor-pointer"
        >
          {lang === 'ar' ? 'تحديث الطلبات ↻' : lang === 'fr' ? 'Actualiser ↻' : 'Refresh Leads ↻'}
        </button>
      </div>

      {/* Leads List */}
      {loading ? (
        <div className="py-20 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-text-secondary text-sm">
            {lang === 'ar' ? 'جاري البحث عن طلبات مطابقة بنظام PostGIS...' : lang === 'fr' ? 'Recherche des leads spatiaux...' : 'Searching matching leads with PostGIS...'}
          </p>
        </div>
      ) : leads.length === 0 ? (
        <div className="p-12 text-center bg-surface-warm rounded-3xl border border-border-subtle">
          <AlertCircle className="w-10 h-10 text-text-tertiary mx-auto mb-3" />
          <h3 className="text-base font-bold text-primary">
            {lang === 'ar' ? 'لا توجد طلبات جديدة حالياً في نطاقك' : lang === 'fr' ? 'Aucune nouvelle demande dans votre rayon' : 'No new requests in your coverage area'}
          </h3>
          <p className="text-xs text-text-secondary mt-1 max-w-md mx-auto">
            {lang === 'ar'
              ? 'الطلبات تظهر فور إرسالها من زبائن منطقتك الجغرافية. يمكنك توسيع نطاق التغطية أو تعديل الولاية والبلدية في الإعدادات.'
              : lang === 'fr'
              ? 'Les demandes des clients s’affichent instantanément selon votre rayon d’intervention. Vous pouvez élargir votre zone dans les paramètres.'
              : 'Requests appear immediately when customers submit in your area. You can expand your coverage radius in settings.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {leads.map((lead) => {
            const quoteCount = lead.quotes?.length || 0;
            const isQuotedFull = quoteCount >= 4;

            return (
              <div
                key={lead.id}
                className="p-6 rounded-3xl bg-white shadow-sm hover:shadow-md border border-border-subtle flex flex-col justify-between gap-5 transition-all"
              >
                <div>
                  {/* Top info badge row */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="px-3 py-1 rounded-full bg-surface-tint-teal text-secondary text-xs font-bold">
                      {formatServiceName(lead.service, lang)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        lead.urgency === 'EMERGENCY'
                          ? 'bg-red-50 text-red-600 border border-red-200'
                          : 'bg-surface-subtle text-text-secondary'
                      }`}
                    >
                      {formatUrgency(lead.urgency, lang)}
                    </span>
                  </div>

                  {/* Commune & Spatial distance */}
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary mb-3">
                    <MapPin className="w-4 h-4 text-secondary shrink-0" />
                    <span>
                      {formatCommuneName(lead.commune, lang)}
                    </span>
                    {lead.distance_km !== undefined && (
                      <span className="font-mono text-text-tertiary">
                        ({lead.distance_km} km)
                      </span>
                    )}
                  </div>

                  {/* Breakdown photos if attached */}
                  {lead.photoUrls && lead.photoUrls.length > 0 && (
                    <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                      {lead.photoUrls.map((pUrl: string, idx: number) => (
                        <img
                          key={idx}
                          src={getFileUrl(pUrl)}
                          alt="Panne"
                          className="w-14 h-14 rounded-xl object-cover border border-border-subtle shrink-0"
                        />
                      ))}
                    </div>
                  )}

                  {/* Questionnaire responses preview */}
                  {lead.intakeResponses && (
                    <div className="p-3.5 rounded-2xl bg-surface-warm text-xs flex flex-col gap-1.5 mb-3 border border-border-subtle/50">
                      {Object.keys(lead.intakeResponses).map((key) => (
                        <div key={key} className="flex justify-between items-center text-[11px] gap-2">
                          <span className="text-text-tertiary font-medium">
                            {formatQuestionTitle(lead.service?.intakeSchema?.properties?.[key] || null, key, lang)}:
                          </span>
                          <span className="font-bold text-text-primary">
                            {formatQuestionOption(key, lead.intakeResponses[key], lang)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Darija voice note player if present */}
                  {lead.voiceNoteUrl && (
                    <div className="p-3 rounded-2xl bg-surface-tint-teal border border-secondary-container flex items-center gap-2 mb-3">
                      <Mic className="w-4 h-4 text-secondary shrink-0" />
                      <audio src={getFileUrl(lead.voiceNoteUrl)} controls className="h-7 w-full text-xs" />
                    </div>
                  )}

                  {/* Client phone privacy guarantee notice */}
                  <div className="flex items-center gap-1.5 text-[11px] text-text-tertiary mt-2">
                    <Lock className="w-3.5 h-3.5 text-text-tertiary" />
                    <span>{t.clientPhoneMasked}</span>
                  </div>
                </div>

                {/* Bottom quote action footer */}
                <div className="pt-4 border-t border-border-subtle flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-[11px] text-text-tertiary">{t.quotesReceived}</span>
                    <span className="text-xs font-mono font-bold text-text-primary">
                      {quoteCount} / 4
                    </span>
                  </div>

                  {isQuotedFull ? (
                    <span className="px-4 py-2 rounded-full bg-surface-subtle text-text-tertiary text-xs font-bold">
                      {lang === 'ar' ? 'اكتمل الحد' : lang === 'fr' ? 'Complet (4/4)' : 'Cap reached (4/4)'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openQuoteModal(lead)}
                      className="px-4 py-2 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.submitQuoteBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quote Submission Modal */}
      <dialog
        ref={quoteDialogRef}
        onClose={closeQuoteModal}
        aria-labelledby="quote-dialog-title"
        className="p-0 rounded-3xl bg-white shadow-2xl max-w-lg w-full border border-border-subtle backdrop:bg-forest-dark/60 text-text-primary"
      >
        <div className="p-6 md:p-8 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
            <h2 id="quote-dialog-title" className="text-lg font-bold text-primary flex items-center gap-2">
              <Send className="w-5 h-5 text-secondary" />
              <span>{t.submitQuoteBtn}</span>
            </h2>
            <button
              type="button"
              onClick={closeQuoteModal}
              className="p-2 rounded-full hover:bg-surface-subtle text-text-secondary transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {quoteError && (
            <div className="mt-4 p-3.5 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200">
              {quoteError}
            </div>
          )}

          {quoteSuccessMsg && (
            <div className="mt-4 p-3.5 rounded-2xl bg-green-50 text-green-700 text-xs border border-green-200 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span>{quoteSuccessMsg}</span>
            </div>
          )}

          <form onSubmit={handleQuoteSubmit} className="mt-5 flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {t.quotePriceLabel}
              </label>
              <input
                type="number"
                required
                min={500}
                step={100}
                value={quotePrice}
                onChange={(e) => setQuotePrice(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm font-bold text-primary focus:outline-none focus:border-secondary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {t.quoteDurationLabel}
              </label>
              <input
                type="text"
                required
                value={quoteDuration}
                onChange={(e) => setQuoteDuration(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: ساعتان / صباح الغد' : lang === 'fr' ? 'Ex: 2 heures / Demain matin' : 'e.g. 2 hours / Tomorrow morning'}
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {t.quoteNoteLabel}
              </label>
              <textarea
                rows={3}
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: تشخيص دقيق، التنقل مشمول وضمان على التصليح.' : lang === 'fr' ? 'Ex: Diagnostic précis, déplacement inclus et garantie sur la réparation.' : 'e.g. Accurate diagnostics, travel included, work guaranteed.'}
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary resize-none"
              />
            </div>

            {/* Atomic Credits Fee Notice */}
            <div className="p-3.5 rounded-2xl bg-surface-tint-teal border border-secondary-container flex items-center gap-2.5 text-xs text-secondary font-semibold">
              <Coins className="w-4 h-4 text-secondary shrink-0" />
              <span>{t.quoteFeeNotice}</span>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={closeQuoteModal}
                className="flex-1 py-3 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={quoteSubmitting}
                className="flex-1 py-3 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {quoteSubmitting ? (
                  <span>{t.submitting}</span>
                ) : (
                  <>
                    <span>{t.confirmQuote}</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </dialog>

      {/* KYC Submission Modal */}
      <dialog
        ref={kycDialogRef}
        onClose={closeKycModal}
        aria-labelledby="kyc-dialog-title"
        className="p-0 rounded-3xl bg-white shadow-2xl max-w-lg w-full border border-border-subtle backdrop:bg-forest-dark/60 text-text-primary"
      >
        <div className="p-6 md:p-8 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
            <h2 id="kyc-dialog-title" className="text-lg font-bold text-primary flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-secondary" />
              <span>{lang === 'ar' ? 'توثيق الهوية البيومترية (KYC)' : lang === 'fr' ? 'Vérification Biométrique KYC' : 'Biometric Identity Verification (KYC)'}</span>
            </h2>
            <button
              type="button"
              onClick={closeKycModal}
              className="p-2 rounded-full hover:bg-surface-subtle text-text-secondary transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {kycError && (
            <div className="mt-4 p-3.5 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200">
              {kycError}
            </div>
          )}

          {kycSuccessMsg && (
            <div className="mt-4 p-3.5 rounded-2xl bg-green-50 text-green-700 text-xs border border-green-200 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span>{kycSuccessMsg}</span>
            </div>
          )}

          <form onSubmit={handleKycSubmit} className="mt-5 flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'رقم التعريف الوطني (NIN - 18 رقماً)' : lang === 'fr' ? 'Numéro d’Identification National (NIN - 18 chiffres)' : 'National Identification Number (NIN - 18 digits)'}
              </label>
              <input
                type="text"
                required
                value={ninNumber}
                onChange={(e) => setNinNumber(e.target.value)}
                placeholder="107050012345678901"
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm font-mono focus:outline-none focus:border-secondary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'صورة بطاقة التعريف (الوجه الأمامي)' : lang === 'fr' ? 'CNI Recto (Face avant)' : 'National ID Front'}
              </label>
              <input
                type="file"
                required
                accept="image/*,application/pdf"
                onChange={(e) => setCniFrontFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-secondary/10 file:text-secondary hover:file:bg-secondary/20 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'صورة بطاقة التعريف (الوجه الخلفي)' : lang === 'fr' ? 'CNI Verso (Face arrière)' : 'National ID Back'}
              </label>
              <input
                type="file"
                required
                accept="image/*,application/pdf"
                onChange={(e) => setCniBackFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-secondary/10 file:text-secondary hover:file:bg-secondary/20 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'بطاقة الحرفي أو السجل التجاري (اختياري)' : lang === 'fr' ? 'Carte d’artisan ou Registre de commerce (optionnel)' : 'Artisan Card or Commercial Register (optional)'}
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setArtisanCardFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-surface-subtle file:text-text-secondary hover:file:bg-border-subtle cursor-pointer"
              />
            </div>

            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={closeKycModal}
                className="flex-1 py-3 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={kycSubmitting}
                className="flex-1 py-3 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {kycSubmitting ? (
                  <span>{t.submitting}</span>
                ) : (
                  <span>{lang === 'ar' ? 'إرسال الملف للتوثيق' : lang === 'fr' ? 'Transmettre le dossier' : 'Submit KYC Documents'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}

export default function ProDashboardPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <ProPortalContent />
    </Suspense>
  );
}
