'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatWilayaName,
  formatQuestionTitle,
  formatQuestionOption,
} from '@/lib/translations';
import {
  fetchServiceIntake,
  fetchCommunes,
  fetchWilayas,
  createServiceRequest,
  uploadFile,
  getFileUrl,
} from '@/lib/api';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { EqdiliMark } from '@/components/EqdiliMark';
import RoleGuard from '@/components/RoleGuard';

function normalizeAlgerianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('213') && digits.length >= 12) {
    return `+${digits.slice(0, 12)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `+213${digits.slice(1)}`;
  }
  if (digits.length === 9 && ['5', '6', '7'].includes(digits[0])) {
    return `+213${digits}`;
  }
  return raw.startsWith('+') ? raw : `+213${digits.replace(/^0+/, '')}`;
}

function RequestIntakeContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawLang = params?.lang as string;
  const slug = params?.slug as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [service, setService] = useState<any>(null);
  const [wilayas, setWilayas] = useState<any[]>([]);
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number | ''>('');
  const [communes, setCommunes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Searchable Dropdown States (Step 2)
  const [wilayaOpen, setWilayaOpen] = useState(false);
  const [wilayaSearch, setWilayaSearch] = useState('');
  const [communeOpen, setCommuneOpen] = useState(false);
  const [communeSearch, setCommuneSearch] = useState('');

  // Form State
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [problemDetails, setProblemDetails] = useState<string>(searchParams.get('problem') || '');
  const [communeId, setCommuneId] = useState<string>(searchParams.get('communeId') || '');
  const [addressLine, setAddressLine] = useState<string>('');
  const [urgency, setUrgency] = useState<'EMERGENCY' | 'STANDARD' | 'FLEXIBLE'>('EMERGENCY');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [consentChecked, setConsentChecked] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Audio recorder hook (30s Darija memo)
  const {
    isRecording,
    recordingDuration,
    audioUrl,
    base64Audio,
    startRecording,
    stopRecording,
    resetRecording,
  } = useAudioRecorder(30);

  useEffect(() => {
    // Pre-fill logged-in user info if present
    try {
      const token = localStorage.getItem('eqdili_token');
      const savedUserStr = localStorage.getItem('eqdili_user');
      if (token && savedUserStr) {
        const u = JSON.parse(savedUserStr);
        setIsAuthenticated(true);
        if (u.fullName) setCustomerName(u.fullName);
        if (u.phoneNumber) {
          setCustomerPhone(u.phoneNumber.replace(/^\+213/, ''));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [intakeData, wilayasData] = await Promise.all([
          fetchServiceIntake(slug),
          fetchWilayas(false),
        ]);
        setService(intakeData);
        setWilayas(Array.isArray(wilayasData) ? wilayasData : []);

        // Pre-select default option for first schema question if empty
        const props = intakeData?.intakeSchema?.properties || {};
        const initialAnswers: Record<string, any> = {};
        Object.entries(props).forEach(([fieldName, prop]: [string, any]) => {
          if (Array.isArray(prop.enum) && prop.enum.length > 0) {
            initialAnswers[fieldName] = prop.enum[0];
          }
        });
        if (Object.keys(initialAnswers).length > 0) {
          setAnswers((prev) => ({ ...initialAnswers, ...prev }));
        }

        let initialWilaya = 7;
        if (Array.isArray(wilayasData) && wilayasData.length > 0) {
          const activeW = wilayasData.find((w: any) => w.isActive) || wilayasData[0];
          initialWilaya = activeW ? activeW.code : wilayasData[0].code;
        }
        setSelectedWilayaCode(initialWilaya);

        const communesData = await fetchCommunes(initialWilaya);
        const list = Array.isArray(communesData) ? communesData : [];
        setCommunes(list);
        if (!communeId && list.length > 0) {
          setCommuneId(String(list[0].id));
        }
      } catch (err) {
        console.error(err);
        setErrorMessage(
          lang === 'ar' ? 'تعذر تحميل تفاصيل الخدمة' : 'Failed to load service questionnaire'
        );
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [slug]);

  const handleWilayaChange = async (newWilayaCode: number) => {
    setSelectedWilayaCode(newWilayaCode);
    setWilayaOpen(false);
    setWilayaSearch('');
    try {
      const communesData = await fetchCommunes(newWilayaCode);
      const list = Array.isArray(communesData) ? communesData : [];
      setCommunes(list);
      if (list.length > 0) {
        setCommuneId(String(list[0].id));
      } else {
        setCommuneId('');
      }
    } catch {
      setCommunes([]);
      setCommuneId('');
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (uploadedPhotos.length >= 3) {
      alert(t.maxPhotosAlert);
      return;
    }

    setUploadingPhoto(true);
    try {
      const remainingSlots = 3 - uploadedPhotos.length;
      const toUpload = Array.from(files).slice(0, remainingSlots);
      for (const file of toUpload) {
        const res = await uploadFile(file, 'image');
        setUploadedPhotos((prev) => [...prev, res.url]);
      }
    } catch (err: any) {
      alert(
        err.message ||
          (lang === 'ar' ? 'خطأ في تحميل الصورة' : lang === 'fr' ? 'Erreur de téléchargement' : 'Error uploading photo')
      );
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const removePhoto = (index: number) => {
    setUploadedPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAnswerChange = (fieldName: string, optionValue: any) => {
    setAnswers((prev) => ({ ...prev, [fieldName]: optionValue }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isAuthenticated) {
      const digits = customerPhone.replace(/\D/g, '');
      if (digits.length < 9) {
        setErrorMessage(
          lang === 'ar'
            ? 'يرجى إدخال رقم هاتف جزائري صحيح مكون من 9 أرقام'
            : lang === 'fr'
            ? 'Veuillez entrer un numéro de téléphone algérien valide'
            : 'Please enter a valid 9-digit Algerian phone number'
        );
        return;
      }
    }

    if (!consentChecked) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى الموافقة على شروط التواصل بخصوص الطلب'
          : 'Please confirm contact consent'
      );
      return;
    }

    setSubmitting(true);
    try {
      const selectedCommuneObj = communes.find((c) => String(c.id) === String(communeId));
      const token = localStorage.getItem('eqdili_token') || undefined;
      const urgencyMapped = urgency === 'STANDARD' ? 'TODAY' : urgency;

      const finalResponses = {
        ...answers,
        ...(problemDetails.trim() ? { details: problemDetails.trim() } : {}),
      };

      const payload: any = {
        serviceSlug: service?.slug || slug,
        wilayaCode: selectedCommuneObj?.wilayaCode || Number(selectedWilayaCode) || 7,
        communeId: Number(communeId) || (selectedCommuneObj ? selectedCommuneObj.id : 1),
        addressNotes:
          addressLine.trim() ||
          (selectedCommuneObj ? formatCommuneName(selectedCommuneObj, lang) : undefined),
        latitude: selectedCommuneObj?.latitude || 34.8504,
        longitude: selectedCommuneObj?.longitude || 5.7281,
        urgency: urgencyMapped,
        intakeResponses: finalResponses,
        voiceNoteUrl: base64Audio || undefined,
        photoUrls: uploadedPhotos,
      };

      if (!token) {
        payload.customerInfo = {
          fullName: customerName.trim() || (lang === 'ar' ? 'زبون' : 'Client'),
          phoneNumber: normalizeAlgerianPhone(customerPhone),
        };
      }

      const res = await createServiceRequest(payload, token);
      setSubmissionSuccess(res);
    } catch (err: any) {
      setErrorMessage(
        err.message ||
          (lang === 'ar'
            ? 'خطأ في إنشاء الطلب'
            : lang === 'fr'
            ? 'Erreur lors de la création de la demande'
            : 'Error creating service request')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedWilayaObj = wilayas.find((w) => Number(w.code) === Number(selectedWilayaCode));
  const selectedCommuneObj = communes.find((c) => String(c.id) === String(communeId));
  const serviceDisplayName = formatServiceName(service || { slug, nameAr: slug, nameFr: slug }, lang);
  const schemaProperties = service?.intakeSchema?.properties || {};
  const schemaEntries = Object.entries(schemaProperties);

  const fallbackIssues =
    lang === 'ar'
      ? ['تسرب ماء', 'انسداد', 'سخان الماء']
      : lang === 'fr'
      ? ['Fuite d’eau', 'Canalisation bouchée', 'Chauffe-eau']
      : ['Water leak', 'Blocked drain', 'Water heater'];

  const selectedIssueLabel = (() => {
    const firstKey = Object.keys(answers)[0];
    if (firstKey && answers[firstKey]) {
      return formatQuestionOption(firstKey, answers[firstKey], lang);
    }
    if (problemDetails.trim()) return problemDetails.trim();
    return serviceDisplayName;
  })();

  const serviceIcon =
    slug.includes('fuite') || slug.includes('plomb')
      ? 'plumbing'
      : slug.includes('electr')
      ? 'bolt'
      : slug.includes('clim')
      ? 'ac_unit'
      : 'kitchen';

  const remainingVoiceSeconds = Math.max(0, 30 - recordingDuration);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4">
        <div className="animate-spin w-10 h-10 border-4 border-primary-container border-t-transparent rounded-full mb-4" />
        <p className="text-text-secondary font-semibold text-sm">
          {lang === 'ar'
            ? 'جاري تحميل نموذج الخدمة...'
            : lang === 'fr'
            ? 'Chargement du formulaire...'
            : 'Loading service intake...'}
        </p>
      </div>
    );
  }

  if (submissionSuccess) {
    return (
      <div className="min-h-[75vh] bg-surface flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md p-6 sm:p-8 rounded-2xl bg-surface-container-lowest elevation-2 border border-border-subtle flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-secondary-container text-secondary flex items-center justify-center mb-5">
            <span
              className="material-symbols-outlined text-[36px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              check_circle
            </span>
          </div>
          <h2 className="text-2xl font-bold text-primary">{t.requestSuccessTitle}</h2>
          <p className="text-sm text-text-secondary mt-2.5 leading-relaxed">{t.requestSuccessDesc}</p>

          <div className="w-full mt-6 p-4 rounded-xl bg-surface-warm border border-border-subtle text-start text-xs space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-text-tertiary">{t.orderNumber}</span>
              <span className="font-mono font-bold text-primary">{submissionSuccess.id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-text-tertiary">{t.orderStatus}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-bold">
                {submissionSuccess.status}
              </span>
            </div>
          </div>

          <div className="w-full mt-6 flex flex-col gap-3">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => router.push(`/${lang}/request/track/${submissionSuccess.id}`)}
                className="w-full min-h-[48px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{t.trackOrderBtn}</span>
                <span className="material-symbols-outlined text-[18px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </button>
            ) : (
              <>
                <p className="text-xs text-text-secondary bg-surface-tint-teal rounded-lg px-3 py-2 border border-secondary/20">
                  {lang === 'ar'
                    ? 'سجّل الدخول أو أنشئ حساباً لمتابعة طلبك وقبول عروض الأسعار.'
                    : lang === 'fr'
                    ? 'Connectez-vous ou créez un compte pour suivre votre demande et accepter un devis.'
                    : 'Sign in or create an account to track your request and accept quotes.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/${lang}/auth/login?redirect=${encodeURIComponent(
                        `/${lang}/request/track/${submissionSuccess.id}`
                      )}`
                    )
                  }
                  className="w-full min-h-[48px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{t.login}</span>
                  <span className="material-symbols-outlined text-[18px]">
                    {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/${lang}/auth/register?redirect=${encodeURIComponent(
                        `/${lang}/request/track/${submissionSuccess.id}`
                      )}`
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl border border-primary-container text-sm font-semibold text-primary-container hover:bg-surface-tint-teal transition-all cursor-pointer"
                >
                  {t.signup}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => router.push(`/${lang}`)}
              className="w-full min-h-[44px] rounded-xl border border-border-strong text-sm font-semibold text-text-secondary hover:bg-surface-subtle transition-all cursor-pointer"
            >
              {t.returnHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const filteredWilayas = wilayas.filter((w) =>
    formatWilayaName(w, lang).toLowerCase().includes(wilayaSearch.trim().toLowerCase())
  );
  const filteredCommunes = communes.filter((c) =>
    formatCommuneName(c, lang).toLowerCase().includes(communeSearch.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Compact Wizard Top Header + Progress Stepper (Stitch 03/04/05) */}
      <header className="sticky top-0 md:top-16 z-30 bg-surface-container-lowest shadow-sm">
        <div className="max-w-xl mx-auto px-4 pt-2.5 pb-3">
          {/* Top Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={t.back}
                onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : router.back())}
                className="w-10 h-10 -ms-2 flex items-center justify-center rounded-full text-primary hover:bg-surface-container-low active:scale-95 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[22px]">
                  {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
                </span>
              </button>
              <div className="flex items-center gap-2 md:hidden">
                <EqdiliMark className="w-7 h-7" />
                <span className="text-lg font-bold tracking-tight text-primary">{t.brand}</span>
              </div>
              <span className="hidden md:inline text-sm font-bold text-primary">
                {lang === 'ar' ? 'طلب خدمة جديدة' : lang === 'fr' ? 'Nouvelle demande' : 'New Request'}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 bg-surface-tint-teal text-secondary px-3 py-1.5 rounded-full">
              <span className="material-symbols-outlined text-[16px]">{serviceIcon}</span>
              <span className="text-xs font-semibold truncate max-w-[160px]">{serviceDisplayName}</span>
            </div>
          </div>

          {/* 3-Step Named Progress Bar */}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span className="inline-flex items-center justify-center bg-primary-container text-on-primary px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
              {lang === 'ar' ? `${step} من 3` : `${step} / 3`}
            </span>
            <div className="grid grid-cols-3 gap-1.5 flex-1">
              {[
                { num: 1, label: lang === 'ar' ? 'المشكل' : lang === 'fr' ? 'Problème' : 'Problem' },
                { num: 2, label: lang === 'ar' ? 'الموقع' : lang === 'fr' ? 'Lieu' : 'Location' },
                { num: 3, label: lang === 'ar' ? 'الاتصال' : lang === 'fr' ? 'Contact' : 'Contact' },
              ].map((s) => {
                const isDone = step > s.num;
                const isCurrent = step === s.num;
                return (
                  <div key={s.num} className="flex flex-col gap-1">
                    <div
                      className={`h-1.5 w-full rounded-full transition-colors ${
                        isDone
                          ? 'bg-secondary'
                          : isCurrent
                          ? 'bg-primary-container'
                          : 'bg-surface-container-high'
                      }`}
                    />
                    <span
                      className={`text-[11px] truncate ${
                        isDone
                          ? 'text-secondary font-semibold'
                          : isCurrent
                          ? 'text-primary-container font-bold'
                          : 'text-text-tertiary'
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-6 pb-36">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* ---------------- STEP 1: PROBLEM ---------------- */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-primary">
                  {lang === 'ar' ? 'اشرحلنا المشكل' : lang === 'fr' ? 'Expliquez-nous le problème' : 'Tell us what is wrong'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {lang === 'ar'
                    ? 'اختار نوع العطب باه نبعثولك الحرفي المناسب ليك في أسرع وقت.'
                    : lang === 'fr'
                    ? 'Sélectionnez le type de panne pour trouver l’artisan adapté.'
                    : 'Choose the issue type so we match the right pro.'}
                </p>
              </div>

              {/* Dynamic Schema Questions or Fallback Issue Chips */}
              {schemaEntries.length > 0 ? (
                <div className="space-y-4">
                  {schemaEntries.map(([fieldName, prop]: [string, any]) => (
                    <div key={fieldName} className="space-y-2.5">
                      <label className="block text-sm font-bold text-primary">
                        {formatQuestionTitle(fieldName, prop.title || fieldName, lang)}
                      </label>
                      {Array.isArray(prop.enum) ? (
                        <div className="grid grid-cols-1 gap-2.5">
                          {prop.enum.map((opt: string) => {
                            const selected = answers[fieldName] === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => handleAnswerChange(fieldName, opt)}
                                className={`min-h-[54px] w-full px-4 py-3 rounded-xl flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer ${
                                  selected
                                    ? 'bg-primary-container text-on-primary border-2 border-primary-container shadow-sm'
                                    : 'bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-primary-container'
                                }`}
                              >
                                <span className="text-[15px] font-semibold text-start">
                                  {formatQuestionOption(fieldName, opt, lang)}
                                </span>
                                <span
                                  className={`material-symbols-outlined text-[20px] ${
                                    selected ? 'text-amber-star' : 'text-outline-variant'
                                  }`}
                                  style={selected ? { fontVariationSettings: "'FILL' 1" } : undefined}
                                >
                                  {selected ? 'check_circle' : 'radio_button_unchecked'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={answers[fieldName] || ''}
                          onChange={(e) => handleAnswerChange(fieldName, e.target.value)}
                          className="w-full min-h-[48px] rounded-xl bg-surface-container-lowest border border-border-strong px-4 py-2.5 text-sm outline-none focus:border-primary-container"
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {fallbackIssues.map((issue) => {
                    const selected = answers.issue === issue;
                    return (
                      <button
                        key={issue}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleAnswerChange('issue', issue)}
                        className={`min-h-[54px] w-full px-4 py-3 rounded-xl flex items-center justify-between transition-all cursor-pointer ${
                          selected
                            ? 'bg-primary-container text-on-primary border-2 border-primary-container shadow-sm'
                            : 'bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-primary-container'
                        }`}
                      >
                        <span className="text-[15px] font-semibold">{issue}</span>
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            selected ? 'text-amber-star' : 'text-outline-variant'
                          }`}
                          style={selected ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          {selected ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Optional Details Textarea */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-primary" htmlFor="problem-details">
                  {lang === 'ar' ? 'تفاصيل إضافية' : lang === 'fr' ? 'Détails supplémentaires' : 'Additional details'}{' '}
                  <span className="text-xs font-medium text-text-secondary">
                    ({lang === 'ar' ? 'اختياري' : lang === 'fr' ? 'optionnel' : 'optional'})
                  </span>
                </label>
                <textarea
                  id="problem-details"
                  rows={3}
                  value={problemDetails}
                  onChange={(e) => setProblemDetails(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: كاين تسرب ماء تحت لافابو تاع الكوزينة من الصباح...'
                      : lang === 'fr'
                      ? 'Ex: fuite d’eau sous l’évier de la cuisine depuis ce matin...'
                      : 'e.g. water leak under kitchen sink since this morning...'
                  }
                  className="w-full rounded-xl bg-surface-container-lowest border border-border-subtle px-4 py-3 text-sm text-on-surface placeholder:text-text-tertiary focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none resize-none"
                />
              </div>

              {/* Prominent Optional 30s Darija Voice-Note Recorder */}
              <section className="bg-surface-container-lowest rounded-xl border border-border-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={isRecording ? stopRecording : startRecording}
                      aria-label={isRecording ? t.stopRecording : t.recordVoice}
                      className={`relative w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer ${
                        isRecording
                          ? 'bg-amber-bg text-tertiary'
                          : 'bg-surface-tint-teal text-primary-container hover:bg-secondary-container'
                      }`}
                    >
                      {isRecording && (
                        <span className="absolute inset-0 rounded-full bg-amber-star/30 recording-pulse" />
                      )}
                      <span className="material-symbols-outlined relative z-10">
                        {isRecording ? 'stop' : 'mic'}
                      </span>
                    </button>
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-primary">
                        {isRecording
                          ? lang === 'ar'
                            ? 'جاري التسجيل... اضغط للإيقاف'
                            : t.recordingActive
                          : lang === 'ar'
                          ? 'سجّل 30 ثانية بالدارجة'
                          : t.voiceMemoLabel}
                      </span>
                      <span className="text-xs text-text-secondary">
                        {lang === 'ar' ? 'اشرح بصوتك إذا ماقدرتش تكتب' : t.voiceMemoHelp}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums shrink-0 ${
                      isRecording
                        ? 'bg-amber-bg text-tertiary'
                        : 'bg-surface-subtle text-text-secondary'
                    }`}
                  >
                    00:{String(isRecording ? remainingVoiceSeconds : 30).padStart(2, '0')}
                  </div>
                </div>

                {audioUrl && (
                  <div className="flex items-center gap-2 pt-2 border-t border-border-subtle">
                    <audio controls src={audioUrl} className="h-9 flex-1" />
                    <button
                      type="button"
                      onClick={resetRecording}
                      className="min-h-[36px] px-3 rounded-lg bg-surface-subtle hover:bg-error-container text-error text-xs font-semibold cursor-pointer"
                    >
                      {t.deleteVoice}
                    </button>
                  </div>
                )}
              </section>

              {/* Optional Photo Upload Area */}
              <section className="space-y-3">
                <label
                  htmlFor="photo-upload"
                  className="cursor-pointer block w-full rounded-xl border-2 border-dashed border-border-strong bg-surface-warm hover:bg-surface-tint-teal/50 hover:border-primary-container transition-all p-4 text-center"
                >
                  <input
                    ref={photoInputRef}
                    id="photo-upload"
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoSelect}
                    disabled={uploadingPhoto || uploadedPhotos.length >= 3}
                    className="sr-only"
                  />
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <div className="w-11 h-11 rounded-full bg-surface-container-lowest border border-border-subtle flex items-center justify-center text-secondary">
                      <span className="material-symbols-outlined">
                        {uploadingPhoto ? 'hourglass_top' : 'add_a_photo'}
                      </span>
                    </div>
                    <span className="text-sm font-bold text-primary">
                      {uploadingPhoto
                        ? t.loading
                        : lang === 'ar'
                        ? 'أضف صور للمشكل (اختياري)'
                        : t.photosLabel}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {lang === 'ar' ? `حتى 3 صور (${uploadedPhotos.length}/3)` : `${uploadedPhotos.length}/3`}
                    </span>
                  </div>
                </label>

                {uploadedPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {uploadedPhotos.map((url, idx) => (
                      <div key={idx} className="relative h-24 rounded-xl overflow-hidden border border-border-subtle">
                        <img src={getFileUrl(url)} alt={`upload-${idx}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          aria-label="Remove photo"
                          className="absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-forest-dark/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------------- STEP 2: LOCATION & URGENCY ---------------- */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-primary">
                  {lang === 'ar' ? 'وين راه المشكل؟' : lang === 'fr' ? 'Où se situe l’intervention ?' : 'Where is the problem?'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {lang === 'ar'
                    ? 'باش نلقاولك الحرفيين المتوفرين في منطقتك.'
                    : lang === 'fr'
                    ? 'Pour trouver les artisans disponibles près de chez vous.'
                    : 'So we can match artisans available in your area.'}
                </p>
              </div>

              {/* Searchable Wilaya Selector */}
              <div className="relative">
                <label className="block text-sm font-bold text-on-surface mb-1.5">
                  {lang === 'ar' ? 'الولاية' : lang === 'fr' ? 'Wilaya' : 'Wilaya'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setWilayaOpen(!wilayaOpen);
                    setCommuneOpen(false);
                  }}
                  className="w-full min-h-[48px] bg-surface-container-lowest border border-border-strong rounded-xl px-4 py-3 flex items-center justify-between hover:border-primary-container transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-primary-container text-[20px]">location_on</span>
                    <span className="text-sm font-medium text-on-surface">
                      {selectedWilayaObj ? formatWilayaName(selectedWilayaObj, lang) : t.wilayaBiskraCode}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-text-secondary text-[20px]">expand_more</span>
                </button>

                {wilayaOpen && (
                  <div className="absolute z-30 mt-1.5 w-full bg-surface-container-lowest rounded-xl shadow-lg border border-border-subtle overflow-hidden">
                    <div className="p-2 border-b border-border-subtle flex items-center gap-2 bg-surface-warm">
                      <span className="material-symbols-outlined text-text-secondary text-[18px]">search</span>
                      <input
                        type="text"
                        value={wilayaSearch}
                        onChange={(e) => setWilayaSearch(e.target.value)}
                        placeholder={lang === 'ar' ? 'ابحث عن الولاية...' : 'Search wilaya...'}
                        className="w-full bg-transparent border-0 p-1 text-sm text-on-surface placeholder:text-text-tertiary focus:ring-0 outline-none"
                      />
                    </div>
                    <ul className="max-h-48 overflow-y-auto divide-y divide-border-subtle/50">
                      {filteredWilayas.map((w) => {
                        const isSel = Number(w.code) === Number(selectedWilayaCode);
                        return (
                          <li key={w.code}>
                            <button
                              type="button"
                              onClick={() => handleWilayaChange(w.code)}
                              className={`w-full text-start px-4 py-3 text-sm flex items-center justify-between cursor-pointer ${
                                isSel
                                  ? 'text-primary-container bg-surface-tint-teal font-semibold'
                                  : 'text-on-surface hover:bg-surface-container-low'
                              }`}
                            >
                              <span>
                                {formatWilayaName(w, lang)}
                                {!w.isActive && (
                                  <span className="text-[11px] text-text-tertiary ms-2">
                                    ({lang === 'ar' ? 'قريباً' : 'Bientôt'})
                                  </span>
                                )}
                              </span>
                              {isSel && <span className="material-symbols-outlined text-[18px]">check</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Searchable Commune Selector */}
              <div className="relative">
                <label className="block text-sm font-bold text-on-surface mb-1.5">
                  {lang === 'ar' ? 'البلدية' : lang === 'fr' ? 'Commune' : 'Commune'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCommuneOpen(!communeOpen);
                    setWilayaOpen(false);
                  }}
                  className="w-full min-h-[48px] bg-surface-container-lowest border border-border-strong rounded-xl px-4 py-3 flex items-center justify-between hover:border-primary-container transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-text-secondary text-[20px]">search</span>
                    <span className="text-sm font-medium text-on-surface">
                      {selectedCommuneObj ? formatCommuneName(selectedCommuneObj, lang) : t.selectCommune}
                    </span>
                  </div>
                  <span className="material-symbols-outlined text-text-secondary text-[20px]">expand_more</span>
                </button>

                {communeOpen && (
                  <div className="absolute z-30 mt-1.5 w-full bg-surface-container-lowest rounded-xl shadow-lg border border-border-subtle overflow-hidden">
                    <div className="p-2 border-b border-border-subtle flex items-center gap-2 bg-surface-warm">
                      <span className="material-symbols-outlined text-text-secondary text-[18px]">search</span>
                      <input
                        type="text"
                        value={communeSearch}
                        onChange={(e) => setCommuneSearch(e.target.value)}
                        placeholder={lang === 'ar' ? 'ابحث عن البلدية...' : 'Search commune...'}
                        className="w-full bg-transparent border-0 p-1 text-sm text-on-surface placeholder:text-text-tertiary focus:ring-0 outline-none"
                      />
                    </div>
                    <ul className="max-h-48 overflow-y-auto divide-y divide-border-subtle/50">
                      {filteredCommunes.map((c) => {
                        const isSel = String(c.id) === String(communeId);
                        return (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setCommuneId(String(c.id));
                                setCommuneOpen(false);
                                setCommuneSearch('');
                              }}
                              className={`w-full text-start px-4 py-3 text-sm flex items-center justify-between cursor-pointer ${
                                isSel
                                  ? 'text-primary-container bg-surface-tint-teal font-semibold'
                                  : 'text-on-surface hover:bg-surface-container-low'
                              }`}
                            >
                              <span>{formatCommuneName(c, lang)}</span>
                              {isSel && <span className="material-symbols-outlined text-[18px]">check</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Optional Neighborhood Notes */}
              <div>
                <label className="block text-sm font-bold text-on-surface mb-1.5" htmlFor="neighborhood-notes">
                  {lang === 'ar' ? 'الحي أو معلم قريب (اختياري)' : t.neighborhoodLabel}
                </label>
                <textarea
                  id="neighborhood-notes"
                  rows={2}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder={t.addressPlaceholder}
                  className="w-full min-h-[56px] bg-surface-container-lowest border border-border-strong rounded-xl px-4 py-3 text-sm text-on-surface placeholder:text-text-tertiary focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none resize-none"
                />
              </div>

              {/* Privacy Reassurance Card */}
              <div className="bg-surface-tint-teal border border-secondary/15 rounded-xl p-3.5 flex items-start gap-3">
                <span
                  className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  verified_user
                </span>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  {lang === 'ar'
                    ? 'العنوان الدقيق يُشارك فقط مع الحرفي الذي تختاره بعد قبول العرض. الحرفيون يرون البلدية فقط عند معاينة الطلب.'
                    : lang === 'fr'
                    ? 'L’adresse exacte est partagée uniquement avec l’artisan choisi après acceptation du devis.'
                    : 'Your exact street address is only revealed after you accept an artisan quote.'}
                </p>
              </div>

              {/* Clear Urgency Choice */}
              <div className="space-y-2.5 pt-1">
                <label className="block text-sm font-bold text-on-surface">
                  {lang === 'ar' ? 'وقت التدخل المطلوب' : t.urgencyLabel}
                </label>
                <div role="radiogroup" className="space-y-2.5">
                  {[
                    {
                      value: 'EMERGENCY' as const,
                      title: lang === 'ar' ? 'اليوم' : lang === 'fr' ? 'Aujourd’hui (Urgent)' : 'Today (Urgent)',
                      desc: lang === 'ar' ? 'أحتاج حرفياً في أقرب وقت اليوم' : t.urgencyEmergencyDesc,
                    },
                    {
                      value: 'STANDARD' as const,
                      title: lang === 'ar' ? 'خلال 48 ساعة' : lang === 'fr' ? 'Sous 48 heures' : 'Within 48 hours',
                      desc: lang === 'ar' ? 'مناسب خلال اليومين القادمين' : t.urgencyTodayDesc,
                    },
                    {
                      value: 'FLEXIBLE' as const,
                      title: lang === 'ar' ? 'مرن' : lang === 'fr' ? 'Flexible' : 'Flexible',
                      desc: lang === 'ar' ? 'لست مستعجلاً، حسب توفر الحرفي' : t.urgencyFlexibleDesc,
                    },
                  ].map((opt) => {
                    const checked = urgency === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => setUrgency(opt.value)}
                        className={`w-full min-h-[60px] text-start rounded-xl p-3.5 flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer ${
                          checked
                            ? 'border-2 border-primary-container bg-surface-tint-teal/60'
                            : 'border border-border-strong bg-surface-container-lowest hover:border-primary-container/50'
                        }`}
                      >
                        <div>
                          <div className={`text-base font-bold ${checked ? 'text-primary' : 'text-on-surface'}`}>
                            {opt.title}
                          </div>
                          <div className="text-xs sm:text-sm text-text-secondary mt-0.5">{opt.desc}</div>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-primary-container text-on-primary'
                              : 'border-2 border-border-strong bg-surface-container-lowest'
                          }`}
                        >
                          {checked && <span className="material-symbols-outlined text-[16px]">check</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ---------------- STEP 3: REVIEW & CONTACT ---------------- */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-primary-container">
                  {lang === 'ar'
                    ? 'راجع طلبك وأكد الاتصال'
                    : lang === 'fr'
                    ? 'Vérifiez et confirmez'
                    : 'Review & confirm contact'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {lang === 'ar'
                    ? 'تأكد من تفاصيل طلبك وأدخل رقمك لتصلك عروض الحرفيين الموثوقين.'
                    : lang === 'fr'
                    ? 'Vérifiez votre demande pour recevoir les devis d’artisans locaux.'
                    : 'Verify your request details to receive quotes from verified pros.'}
                </p>
              </div>

              {/* Compact Review Summary Card */}
              <section className="bg-surface-container-lowest rounded-xl p-4 border border-border-subtle shadow-sm">
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-border-subtle">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary-container text-[20px]">fact_check</span>
                    <h2 className="text-base font-bold text-on-surface">
                      {lang === 'ar' ? 'ملخص الطلب' : lang === 'fr' ? 'Résumé' : 'Request Summary'}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-secondary bg-surface-tint-teal px-2.5 py-0.5 rounded-full">
                    {lang === 'ar' ? 'جاهز للإرسال' : lang === 'fr' ? 'Prêt' : 'Ready'}
                  </span>
                </div>

                <div className="divide-y divide-border-subtle text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'الخدمة' : 'Service'}</span>
                      <span className="font-medium text-on-surface">{serviceDisplayName}</span>
                    </div>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'المشكل' : 'Problème'}</span>
                      <span className="font-medium text-on-surface">{selectedIssueLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : 'Modifier'}
                    </button>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'البلدية' : 'Commune'}</span>
                      <span className="font-medium text-on-surface">
                        {selectedCommuneObj ? formatCommuneName(selectedCommuneObj, lang) : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : 'Modifier'}
                    </button>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'الاستعجال' : 'Urgence'}</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="w-2 h-2 rounded-full bg-amber-star" />
                        <span className="font-medium text-on-surface">
                          {urgency === 'EMERGENCY'
                            ? lang === 'ar' ? 'عاجل اليوم' : 'Urgent'
                            : urgency === 'STANDARD'
                            ? lang === 'ar' ? 'خلال 48 ساعة' : '48h'
                            : lang === 'ar' ? 'مرن' : 'Flexible'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : 'Modifier'}
                    </button>
                  </div>

                  {(uploadedPhotos.length > 0 || base64Audio) && (
                    <div className="pt-2.5 flex items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="text-[11px] text-text-tertiary">{lang === 'ar' ? 'المرفقات' : 'Pièces jointes'}</span>
                        <div className="flex items-center gap-3 mt-0.5 text-xs font-medium text-on-surface">
                          {uploadedPhotos.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[16px] text-text-secondary">photo_library</span>
                              {uploadedPhotos.length} {lang === 'ar' ? 'صور' : 'photos'}
                            </span>
                          )}
                          {base64Audio && (
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[16px] text-text-secondary">mic</span>
                              {lang === 'ar' ? 'رسالة صوتية' : 'Mémo vocal'}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                      >
                        {lang === 'ar' ? 'تعديل' : 'Modifier'}
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Contact Details Form */}
              <section className="bg-surface-container-lowest rounded-xl p-4 border border-border-subtle shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary-container text-[20px]">contact_phone</span>
                  <h2 className="text-base font-bold text-on-surface">
                    {lang === 'ar' ? 'بيانات الاتصال' : lang === 'fr' ? 'Coordonnées' : 'Contact Details'}
                  </h2>
                </div>

                {!isAuthenticated ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-on-surface" htmlFor="customer-name">
                        {t.fullNameLabel}
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={lang === 'ar' ? 'مثال: أمين بن علي' : 'Amine Benali'}
                        className="w-full min-h-[48px] px-4 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface placeholder:text-text-tertiary focus:ring-2 focus:ring-primary-container focus:border-primary-container outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-on-surface" htmlFor="phone-number">
                        {t.phoneLabel}
                      </label>
                      <div
                        dir="ltr"
                        className="flex items-stretch min-h-[48px] rounded-lg border border-border-strong bg-surface-container-lowest overflow-hidden focus-within:ring-2 focus-within:ring-primary-container focus-within:border-primary-container"
                      >
                        <div className="flex items-center gap-1.5 px-3 bg-surface-subtle border-r border-border-subtle text-primary-container font-bold text-sm shrink-0">
                          <span>+213</span>
                        </div>
                        <input
                          id="phone-number"
                          type="tel"
                          inputMode="numeric"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="6XX XX XX XX"
                          className="flex-1 min-h-[48px] px-3.5 border-0 bg-transparent text-sm text-on-surface placeholder:text-text-tertiary focus:ring-0 outline-none ltr-override"
                        />
                      </div>
                      <p className="text-[11px] text-text-secondary flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px] text-secondary">info</span>
                        <span>
                          {lang === 'ar'
                            ? 'أدخل رقم موبيليس، جيزي، أو أوريدو (9 أرقام بعد +213)'
                            : 'Numéro Mobilis, Djezzy ou Ooredoo (9 chiffres)'}
                        </span>
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="p-3.5 rounded-xl bg-surface-warm border border-border-subtle flex items-center justify-between">
                    <div>
                      <p className="text-xs text-text-tertiary">{lang === 'ar' ? 'الحساب المسجل' : 'Compte connecté'}</p>
                      <p className="text-sm font-bold text-primary">{customerName}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-xs font-semibold">
                      {lang === 'ar' ? 'موثّق' : 'Connecté'}
                    </span>
                  </div>
                )}

                <div className="bg-surface-tint-teal border border-secondary-container rounded-xl p-3 flex items-start gap-2.5">
                  <span
                    className="material-symbols-outlined text-guarantee-blue text-[20px] shrink-0 mt-0.5"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    verified_user
                  </span>
                  <p className="text-xs sm:text-sm text-primary-container leading-relaxed">
                    {t.phoneHelp}
                  </p>
                </div>

                <label className="flex items-start gap-3 min-h-[44px] py-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded border-border-strong text-primary-container focus:ring-primary-container cursor-pointer shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-on-surface leading-relaxed">
                    {lang === 'ar'
                      ? 'أوافق على التواصل معي بخصوص هذا الطلب عبر الهاتف أو الرسائل.'
                      : lang === 'fr'
                      ? 'J’accepte d’être contacté concernant cette demande.'
                      : 'I agree to be contacted regarding this service request.'}
                  </span>
                </label>
              </section>

              {/* What Happens Next */}
              <section className="bg-surface-warm rounded-xl p-4 border border-border-subtle space-y-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-amber-star text-[20px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    tips_and_updates
                  </span>
                  <h2 className="text-sm font-bold text-primary-container">
                    {lang === 'ar' ? 'ماذا يحدث بعد الإرسال؟' : lang === 'fr' ? 'Et ensuite ?' : 'What happens next?'}
                  </h2>
                </div>
                <ul className="space-y-2 text-xs text-text-secondary">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0 font-bold">1</span>
                    <span>
                      {lang === 'ar'
                        ? 'يرسل الحرفيون الموثوقون القريبون منك عدداً محدوداً من عروض الأسعار.'
                        : 'Des artisans vérifiés près de chez vous envoient jusqu’à 3–4 devis.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0 font-bold">2</span>
                    <span>
                      {lang === 'ar'
                        ? 'تقارن الأسعار وتقييمات الزبائن السابقين بكل هدوء وشفافية.'
                        : 'Vous comparez les prix et avis en toute transparence.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0 font-bold">3</span>
                    <span>
                      {lang === 'ar'
                        ? 'تختار الحرفي المناسب لك، وعندها فقط يظهر رقم هاتفك للتواصل المباشر.'
                        : 'Vous choisissez votre artisan, et votre numéro est alors partagé.'}
                    </span>
                  </li>
                </ul>
              </section>

              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>
          )}

          {/* Fixed Bottom Action Bar */}
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border-t border-border-subtle shadow-[0_-4px_16px_rgba(11,59,72,0.06)]">
            <div className="max-w-xl mx-auto px-4 pt-2.5 pb-4 flex flex-col gap-2">
              {step === 1 && (
                <>
                  <p className="text-center text-xs text-secondary flex items-center justify-center gap-1.5">
                    <span
                      className="material-symbols-outlined text-[16px] text-guarantee-blue"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      verified_user
                    </span>
                    <span>
                      {lang === 'ar'
                        ? 'هذا الطلب مجاني تماماً وبدون أي التزام'
                        : lang === 'fr'
                        ? 'Demande 100% gratuite et sans engagement'
                        : '100% free and with zero obligation'}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="w-full min-h-[50px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <span>{lang === 'ar' ? 'التالي: الموقع' : lang === 'fr' ? 'Suivant : Lieu' : 'Next: Location'}</span>
                    <span className="material-symbols-outlined text-[20px]">
                      {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                    </span>
                  </button>
                </>
              )}

              {step === 2 && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="w-full min-h-[50px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
                >
                  <span>
                    {lang === 'ar'
                      ? 'التالي: معلومات الاتصال'
                      : lang === 'fr'
                      ? 'Suivant : Contact'
                      : 'Next: Contact Info'}
                  </span>
                  <span className="material-symbols-outlined text-[20px]">
                    {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                  </span>
                </button>
              )}

              {step === 3 && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[52px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
                >
                  <span>{submitting ? t.submitting : t.submitRequest}</span>
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}

export default function ServiceRequestPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER']} allowGuest={true}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <RequestIntakeContent />
      </Suspense>
    </RoleGuard>
  );
}
