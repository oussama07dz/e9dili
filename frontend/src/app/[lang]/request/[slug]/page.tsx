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
import { fetchServiceIntake, fetchCommunes, fetchWilayas, createServiceRequest, uploadFile, getFileUrl } from '@/lib/api';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import {
  Mic,
  Square,
  RotateCcw,
  CheckCircle,
  AlertCircle,
  MapPin,
  Clock,
  Phone,
  User,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Camera,
  X,
  Upload,
} from 'lucide-react';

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

  // Form State
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [communeId, setCommuneId] = useState<string>(searchParams.get('communeId') || '');
  const [addressLine, setAddressLine] = useState<string>('');
  const [urgency, setUrgency] = useState<'EMERGENCY' | 'STANDARD' | 'FLEXIBLE'>('STANDARD');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Audio recorder hook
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
    async function loadData() {
      try {
        setLoading(true);
        const [intakeData, wilayasData] = await Promise.all([
          fetchServiceIntake(slug),
          fetchWilayas(false),
        ]);
        setService(intakeData);
        setWilayas(wilayasData);

        let initialWilaya = 7;
        if (Array.isArray(wilayasData) && wilayasData.length > 0) {
          const activeW = wilayasData.find((w: any) => w.isActive) || wilayasData[0];
          initialWilaya = activeW ? activeW.code : wilayasData[0].code;
        }
        setSelectedWilayaCode(initialWilaya);

        const communesData = await fetchCommunes(initialWilaya);
        setCommunes(communesData);
        if (!communeId && communesData.length > 0) {
          setCommuneId(String(communesData[0].id));
        }
      } catch (err) {
        console.error(err);
        setErrorMessage('Failed to load questionnaire');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [slug]);

  const handleWilayaChange = async (newWilayaCode: number) => {
    setSelectedWilayaCode(newWilayaCode);
    try {
      const communesData = await fetchCommunes(newWilayaCode);
      setCommunes(communesData);
      if (communesData.length > 0) {
        setCommuneId(String(communesData[0].id));
      } else {
        setCommuneId('');
      }
    } catch (err) {
      console.error('Error fetching communes for wilaya', newWilayaCode, err);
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
      const file = files[0];
      const res = await uploadFile(file, 'image');
      setUploadedPhotos((prev) => [...prev, res.url]);
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ في تحميل الصورة' : lang === 'fr' ? 'Erreur lors du téléchargement de l’image' : 'Error uploading image'));
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const removePhoto = (index: number) => {
    setUploadedPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAnswerChange = (fieldName: string, optionValue: any) => {
    setAnswers({ ...answers, [fieldName]: optionValue });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const selectedCommuneObj = communes.find((c) => String(c.id) === String(communeId));
      const token = localStorage.getItem('eqdili_token') || undefined;

      const urgencyMapped = urgency === 'STANDARD' ? 'TODAY' : urgency;

      const payload: any = {
        serviceSlug: service?.slug || slug,
        wilayaCode: selectedCommuneObj?.wilayaCode || Number(selectedWilayaCode) || 7,
        communeId: Number(communeId) || (selectedCommuneObj ? selectedCommuneObj.id : 1),
        addressNotes: addressLine || (selectedCommuneObj ? formatCommuneName(selectedCommuneObj, lang) : undefined),
        latitude: selectedCommuneObj?.latitude || 36.7538,
        longitude: selectedCommuneObj?.longitude || 3.0588,
        urgency: urgencyMapped,
        intakeResponses: answers,
        voiceNoteUrl: base64Audio || undefined,
        photoUrls: uploadedPhotos,
      };

      if (!token) {
        payload.customerInfo = {
          fullName: customerName || (lang === 'ar' ? 'زبون' : 'Client'),
          phoneNumber: customerPhone.trim(),
        };
      }

      const res = await createServiceRequest(payload, token);
      setSubmissionSuccess(res);
    } catch (err: any) {
      setErrorMessage(err.message || (lang === 'ar' ? 'خطأ في إنشاء الطلب' : lang === 'fr' ? 'Erreur lors de la création de la demande' : 'Error creating service request'));
    } finally {
      setSubmitting(false);
    }
  };

  const Arrow = ArrowRight;
  const BackArrow = ArrowLeft;

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="animate-spin w-10 h-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-text-secondary font-semibold">
          {lang === 'ar' ? 'جاري تحميل نموذج الخدمة...' : lang === 'fr' ? 'Chargement du questionnaire...' : 'Loading questionnaire...'}
        </p>
      </div>
    );
  }

  if (submissionSuccess) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="p-8 rounded-3xl bg-white shadow-xl border border-border-subtle flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-secondary-container text-secondary flex items-center justify-center mb-6">
            <CheckCircle className="w-10 h-10 text-secondary" />
          </div>
          <h2 className="text-2xl font-extrabold text-primary">
            {t.requestSuccessTitle}
          </h2>
          <p className="text-sm text-text-secondary mt-3 leading-relaxed">
            {t.requestSuccessDesc}
          </p>

          <div className={`w-full mt-6 p-4 rounded-2xl bg-surface-subtle ${lang === 'ar' ? 'text-right' : 'text-left'} text-xs flex flex-col gap-2`}>
            <div className="flex justify-between">
              <span className="text-text-tertiary">{t.orderNumber}</span>
              <span className="font-mono font-bold text-primary">{submissionSuccess.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-tertiary">{t.orderStatus}</span>
              <span className="font-bold text-secondary">{submissionSuccess.status}</span>
            </div>
          </div>

          <div className="w-full mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => router.push(`/${lang}/request/track/${submissionSuccess.id}`)}
              className="w-full py-3.5 rounded-full bg-secondary hover:bg-brand-emerald text-white font-bold text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{t.trackOrderBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => router.push(`/${lang}`)}
              className="w-full py-3 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all cursor-pointer"
            >
              {t.returnHome}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const schemaProperties = service?.intakeSchema?.properties || {};

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 md:py-16">
      {/* Step Indicator Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-bold text-text-tertiary uppercase tracking-wider mb-2">
          <span>{formatServiceName(service, lang) || slug}</span>
          <span>{t.stepCount} {step} {t.of} 3</span>
        </div>
        <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
          <div
            className="h-full bg-secondary transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 mb-6 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl border border-border-subtle shadow-sm">
        {/* STEP 1: DYNAMIC INTAKE QUESTIONNAIRE */}
        {step === 1 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-lg font-bold text-primary border-b border-border-subtle pb-3">
              {t.intakeStep1}
            </h2>

            {Object.keys(schemaProperties).map((key) => {
              const prop = schemaProperties[key];
              const title = formatQuestionTitle(prop, key, lang);
              const currentValue = answers[key];

              return (
                <div key={key} className="flex flex-col gap-2.5">
                  <label className="text-xs font-bold text-text-secondary uppercase">
                    {title}
                  </label>

                  {/* Radio Cards / Pills for Enums */}
                  {prop.enum && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {prop.enum.map((optionVal: string) => {
                        const isSelected = currentValue === optionVal;
                        return (
                          <button
                            key={optionVal}
                            type="button"
                            onClick={() => handleAnswerChange(key, optionVal)}
                            className={`p-3.5 rounded-2xl border text-xs font-semibold ${lang === 'ar' ? 'text-right' : 'text-left'} transition-all flex items-center justify-between ${
                              isSelected
                                ? 'border-secondary bg-surface-tint-teal text-secondary'
                                : 'border-border-subtle hover:border-border-strong text-text-primary'
                            }`}
                          >
                            <span className="flex-1">{formatQuestionOption(key, optionVal, lang)}</span>
                            {isSelected && <CheckCircle className="w-4 h-4 text-secondary shrink-0 ms-2" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Fallback for boolean inputs */}
                  {prop.type === 'boolean' && (
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => handleAnswerChange(key, true)}
                        className={`flex-1 py-3 rounded-2xl border text-xs font-bold transition-all ${
                          currentValue === true
                            ? 'border-secondary bg-surface-tint-teal text-secondary'
                            : 'border-border-subtle text-text-secondary'
                        }`}
                      >
                        {t.yes}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAnswerChange(key, false)}
                        className={`flex-1 py-3 rounded-2xl border text-xs font-bold transition-all ${
                          currentValue === false
                            ? 'border-secondary bg-surface-tint-teal text-secondary'
                            : 'border-border-subtle text-text-secondary'
                        }`}
                      >
                        {t.no}
                      </button>
                    </div>
                  )}

                  {/* Free text input for non-enum strings (e.g. issue_description) */}
                  {!prop.enum && prop.type === 'string' && (
                    <textarea
                      value={currentValue || ''}
                      onChange={(e) => handleAnswerChange(key, e.target.value)}
                      placeholder={lang === 'ar' ? 'اشرح تفاصيل المشكل هنا...' : lang === 'fr' ? 'Décrivez les détails de la panne...' : 'Describe the issue details here...'}
                      rows={3}
                      className="w-full px-4 py-3 rounded-2xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
                    />
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full mt-4 py-4 rounded-full bg-primary-container hover:bg-brand-emerald text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <span>{lang === 'ar' ? 'التالي: الموقع والاستعجال' : lang === 'fr' ? 'Suivant : Lieu & Urgence' : 'Next: Location & Urgency'}</span>
              <Arrow className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2: LOCATION & URGENCY */}
        {step === 2 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-lg font-bold text-primary border-b border-border-subtle pb-3">
              {t.intakeStep2}
            </h2>

            {/* Wilaya & Commune Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                  {lang === 'ar' ? 'الولاية (58 ولاية)' : lang === 'fr' ? 'Wilaya (58 wilayas)' : 'Province (58 Provinces)'}
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
                  <select
                    value={selectedWilayaCode}
                    onChange={(e) => handleWilayaChange(Number(e.target.value))}
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-2xl border border-border-strong text-sm appearance-none focus:outline-none focus:border-secondary bg-white"
                  >
                    {wilayas.map((w) => (
                      <option key={w.code} value={w.code}>
                        {w.code} - {formatWilayaName(w, lang)} {w.isActive ? '⭐' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                  {lang === 'ar' ? 'بلدية التدخل' : lang === 'fr' ? 'Commune d’intervention' : 'Intervention Municipality'}
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" />
                  <select
                    value={communeId}
                    onChange={(e) => setCommuneId(e.target.value)}
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-2xl border border-border-strong text-sm appearance-none focus:outline-none focus:border-secondary bg-white"
                  >
                    {communes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {formatCommuneName(c, lang)} ({c.postalCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Address / Neighborhood Notes */}
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                {t.neighborhoodLabel}
              </label>
              <input
                type="text"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: حي العالية، عمارة 14...' : lang === 'fr' ? 'Ex: Cité El Alia, Bâtiment 14...' : 'e.g. El Alia district, Building 14...'}
                className="w-full px-4 py-3 rounded-2xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
              />
            </div>

            {/* Urgency Level Selector */}
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                {t.urgencyLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'EMERGENCY', label: t.urgencyEmergency, desc: t.urgencyEmergencyDesc, color: 'text-red-600' },
                  { id: 'STANDARD', label: t.urgencyToday, desc: t.urgencyTodayDesc, color: 'text-amber-600' },
                  { id: 'FLEXIBLE', label: t.urgencyFlexible, desc: t.urgencyFlexibleDesc, color: 'text-secondary' },
                ].map((item) => {
                  const isSelected = urgency === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setUrgency(item.id as any)}
                      className={`p-3.5 rounded-2xl border ${lang === 'ar' ? 'text-right' : 'text-left'} flex flex-col transition-all cursor-pointer ${
                        isSelected
                          ? 'border-secondary bg-surface-tint-teal'
                          : 'border-border-subtle hover:border-border-strong'
                      }`}
                    >
                      <span className={`text-xs font-bold ${item.color}`}>{item.label}</span>
                      <span className="text-[11px] text-text-tertiary mt-1">{item.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 mt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="py-3.5 px-6 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all flex items-center gap-2 cursor-pointer"
              >
                <BackArrow className="w-4 h-4" />
                <span>{t.back}</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 py-4 rounded-full bg-primary-container hover:bg-brand-emerald text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>{lang === 'ar' ? 'التالي: الصور والرسالة الصوتية' : lang === 'fr' ? 'Suivant : Photos & Mémo Vocal' : 'Next: Photos & Voice Memo'}</span>
                <Arrow className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: PHOTOS, AUDIO MEMO & CONTACT */}
        {step === 3 && (
          <div className="flex flex-col gap-6">
            <h2 className="text-lg font-bold text-primary border-b border-border-subtle pb-3">
              {t.intakeStep3}
            </h2>

            {/* Breakdown Photos Upload */}
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-text-secondary uppercase flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-secondary" />
                  <span>{lang === 'ar' ? 'صور العطل أو الجهاز (اختياري - حتى 3 صور)' : lang === 'fr' ? 'Photos de la panne (optionnel - max 3)' : 'Issue or appliance photos (optional - max 3)'}</span>
                </span>
                <span className="text-xs text-text-tertiary font-mono">{uploadedPhotos.length}/3</span>
              </label>

              <div className="flex flex-wrap gap-3 items-center pt-1">
                {uploadedPhotos.map((url, idx) => (
                  <div key={idx} className="relative w-20 h-20 rounded-2xl overflow-hidden border border-border-strong group">
                    <img src={getFileUrl(url)} alt="Panne" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(idx)}
                      className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1 hover:bg-red-600 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {uploadedPhotos.length < 3 && (
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoSelect}
                      className="hidden"
                      id="photo-upload-input"
                    />
                    <label
                      htmlFor="photo-upload-input"
                      className="w-20 h-20 rounded-2xl border-2 border-dashed border-border-strong hover:border-secondary flex flex-col items-center justify-center cursor-pointer transition-colors bg-surface-subtle"
                    >
                      {uploadingPhoto ? (
                        <div className="animate-spin w-5 h-5 border-2 border-secondary border-t-transparent rounded-full" />
                      ) : (
                        <>
                          <Upload className="w-5 h-5 text-text-tertiary mb-1" />
                          <span className="text-[10px] font-bold text-text-tertiary">{t.addPhoto}</span>
                        </>
                      )}
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* 30-Sec Darija Voice Note Recorder Widget */}
            <div className="p-5 rounded-2xl bg-surface-tint-teal border border-secondary-container flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-secondary uppercase flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-secondary" />
                  <span>{t.voiceMemoLabel}</span>
                </span>
                <span className="text-xs font-mono font-bold text-text-secondary">
                  {recordingDuration}s / 30s
                </span>
              </div>
              <p className="text-xs text-text-secondary">
                {t.voiceMemoHelp}
              </p>

              {/* Audio Controls */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {!isRecording && !audioUrl && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>{t.recordVoice}</span>
                  </button>
                )}

                {isRecording && (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold animate-pulse transition-all shadow-sm cursor-pointer"
                  >
                    <Square className="w-4 h-4 fill-white" />
                    <span>{t.stopRecording} ({recordingDuration}s)</span>
                  </button>
                )}

                {audioUrl && (
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <audio src={audioUrl} controls className="h-10 w-full sm:w-60" />
                    <button
                      type="button"
                      onClick={resetRecording}
                      className="p-2 rounded-full hover:bg-white text-text-secondary transition-colors cursor-pointer"
                      title={t.deleteVoice}
                    >
                      <RotateCcw className="w-4 h-4 text-red-500" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Customer Details */}
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
                {t.fullNameLabel}
              </label>
              <div className="relative flex items-center">
                <User className="absolute left-3.5 rtl:right-3.5 rtl:left-auto w-4 h-4 text-text-tertiary" />
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Amine Biskri"
                  className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-2xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {t.phoneLabel}
              </label>
              <p className="text-[11px] text-text-tertiary mb-2">
                {t.phoneHelp}
              </p>
              <div className="relative flex items-center">
                <Phone className="absolute left-3.5 rtl:right-3.5 rtl:left-auto w-4 h-4 text-text-tertiary" />
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0661234567"
                  className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-2xl border border-border-strong text-sm font-mono focus:outline-none focus:border-secondary"
                />
              </div>
            </div>

            {/* Privacy Invariant Seal */}
            <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border-subtle flex items-start gap-3 text-xs text-text-secondary">
              <ShieldCheck className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
              <span>{t.clientPhoneMasked}</span>
            </div>

            <div className="flex items-center gap-3 mt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="py-3.5 px-6 rounded-full border border-border-subtle text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all flex items-center gap-2 cursor-pointer"
              >
                <BackArrow className="w-4 h-4" />
                <span>{t.back}</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-4 rounded-full bg-primary-container hover:bg-brand-emerald text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <span>{t.submitting}</span>
                ) : (
                  <>
                    <span>{t.submitRequest}</span>
                    <Sparkles className="w-4 h-4 text-secondary-fixed" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

export default function RequestIntakePage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <RequestIntakeContent />
    </Suspense>
  );
}
