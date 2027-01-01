'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCategoryName,
  formatCommuneName,
  formatWilayaName,
  formatQuestionTitle,
  formatQuestionOption,
  formatStatus,
} from '@/lib/translations';
import {
  fetchCategories,
  fetchServiceIntake,
  fetchCommunes,
  fetchWilayas,
  createServiceRequest,
  uploadFile,
  getFileUrl,
  registerUser,
  loginUser,
  setAuthSession,
} from '@/lib/api';
import {
  CatalogCategory,
  CommuneItem,
  FALLBACK_CATEGORIES,
  IntakeSchemaProperty,
  ServiceIntakeData,
  WilayaItem,
  getCategoryMaterialIcon,
  getCategoryDescription,
  suggestCategorySlugFromProblem,
  sortSchemaEntries,
} from '@/lib/catalog';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { EqdiliMark } from '@/components/EqdiliMark';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import { getErrorCode } from '@/lib/types';

type AnswerValue = string | boolean;

interface SubmittedRequestSummary {
  id: string;
  status: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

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

export default function ServiceRequestWizard({ initialSlug }: { initialSlug?: string }) {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const router = useRouter();

  const initialCategoryParam = searchParams.get('category') || '';
  const initialServiceParam = searchParams.get('service') || '';
  const initialCommuneParam = searchParams.get('communeId') || '';
  const initialProblemParam = searchParams.get('problem') || '';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CatalogCategory | null>(null);
  const [service, setService] = useState<ServiceIntakeData | null>(null);
  const [intakeLoading, setIntakeLoading] = useState(false);
  const intakeCacheRef = useRef<Record<string, ServiceIntakeData>>({});

  const [wilayas, setWilayas] = useState<WilayaItem[]>([]);
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number | ''>('');
  const [communes, setCommunes] = useState<CommuneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState<SubmittedRequestSummary | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const stepErrorRef = useRef<HTMLDivElement>(null);

  // Searchable Dropdown States (Step 3)
  const [wilayaOpen, setWilayaOpen] = useState(false);
  const [wilayaSearch, setWilayaSearch] = useState('');
  const [communeOpen, setCommuneOpen] = useState(false);
  const [communeSearch, setCommuneSearch] = useState('');

  // Form State — answers starts empty so nothing is pre-selected to cooling fail or default enum
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [problemDetails, setProblemDetails] = useState<string>(initialProblemParam);
  const [communeId, setCommuneId] = useState<string>(initialCommuneParam);
  const [addressLine, setAddressLine] = useState<string>('');
  const [urgency, setUrgency] = useState<'EMERGENCY' | 'STANDARD' | 'FLEXIBLE'>('EMERGENCY');
  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loginIdentifier, setLoginIdentifier] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState<string>('');
  const [showAuthPassword, setShowAuthPassword] = useState<boolean>(false);
  const [consentChecked, setConsentChecked] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [pendingPhotoFiles, setPendingPhotoFiles] = useState<{ file: File; previewUrl: string }[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const selectedWilayaObj = wilayas.find((w) => Number(w.code) === Number(selectedWilayaCode));
  const selectedCommuneObj = communes.find((c) => String(c.id) === String(communeId));

  // Audio recorder hook (30s Darija memo)
  const {
    isRecording,
    recordingDuration,
    audioBlob,
    audioUrl,
    base64Audio,
    startRecording,
    stopRecording,
    resetRecording,
  } = useAudioRecorder(30);

  useEffect(() => {
    if ((stepError || errorMessage) && stepErrorRef.current) {
      stepErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [stepError, errorMessage]);

  const pickDefaultCommuneId = (communesList: CommuneItem[], wilayaObj?: WilayaItem): string => {
    if (communesList.length === 0) return '';
    if (wilayaObj) {
      const capital = communesList.find(
        (c) =>
          c.nameFr?.toLowerCase() === wilayaObj.nameFr?.toLowerCase() ||
          c.nameAr === wilayaObj.nameAr
      );
      if (capital) return String(capital.id);
    }
    return String(communesList[0].id);
  };

  const loadServiceIntakeCached = async (slugToLoad: string): Promise<ServiceIntakeData | null> => {
    if (intakeCacheRef.current[slugToLoad]) {
      return intakeCacheRef.current[slugToLoad];
    }
    const intakeData = await fetchServiceIntake(slugToLoad);
    if (intakeData) {
      intakeCacheRef.current[slugToLoad] = intakeData;
    }
    return intakeData;
  };

  useEffect(() => {
    let cancelled = false;
    const activeLang = resolveLanguage(rawLang);

    async function loadInitialData() {
      try {
        setLoading(true);
        const [catsRaw, wilayasData] = await Promise.all([
          fetchCategories(),
          fetchWilayas(true),
        ]);
        if (cancelled) return;

        // Pre-fill logged-in user info safely after async await
        try {
          const token = localStorage.getItem('eqdili_token');
          const savedUserStr = localStorage.getItem('eqdili_user');
          if (token && savedUserStr) {
            const u = JSON.parse(savedUserStr);
            if (u.role === 'PRO') {
              setIsAuthenticated(false);
              setErrorMessage(
                activeLang === 'ar'
                  ? 'حساب الحرفي لا يمكنه إرسال طلب زبون. يرجى تسجيل الدخول بحساب زبون.'
                  : activeLang === 'fr'
                  ? 'Un compte artisan ne peut pas publier une demande client. Connectez-vous avec un compte client.'
                  : 'A Pro account cannot submit a customer request. Sign in with a Customer account.'
              );
            } else {
              setIsAuthenticated(true);
              if (u.fullName) setCustomerName(u.fullName);
              if (u.phoneNumber) {
                setCustomerPhone(String(u.phoneNumber).replace(/^\+213/, ''));
              }
            }
          }
        } catch {
          // ignore
        }

        const catsList: CatalogCategory[] =
          Array.isArray(catsRaw) && catsRaw.length > 0 ? catsRaw : FALLBACK_CATEGORIES;
        setCategories(catsList);
        const safeWilayas: WilayaItem[] = Array.isArray(wilayasData)
          ? wilayasData.filter((w) => w.isActive !== false)
          : [];
        setWilayas(safeWilayas);

        // Initialize Wilaya & Communes
        const activeW = safeWilayas.find((w) => w.isActive) || safeWilayas[0];
        const initialWilaya = activeW?.code ?? '';
        setSelectedWilayaCode(initialWilaya);

        const communesData = initialWilaya ? await fetchCommunes(initialWilaya) : [];
        if (cancelled) return;
        const communesList: CommuneItem[] = Array.isArray(communesData)
          ? communesData.filter((commune) => commune.isActive !== false)
          : [];
        setCommunes(communesList);
        if (communesList.length > 0) {
          const hasRequestedCommune =
            initialCommuneParam &&
            communesList.some((c) => String(c.id) === String(initialCommuneParam));
          setCommuneId(
            hasRequestedCommune ? initialCommuneParam : pickDefaultCommuneId(communesList, activeW)
          );
        } else {
          setCommuneId('');
        }

        // Resolve optional pre-selected service or category from route / query params
        const targetServiceSlug = initialSlug || initialServiceParam;
        if (targetServiceSlug) {
          const intakeData = await loadServiceIntakeCached(targetServiceSlug);
          if (cancelled) return;
          if (intakeData) {
            const parentCat =
              catsList.find((c) => c.services?.some((s) => s.slug === intakeData.slug)) || null;
            setSelectedCategory(parentCat);
            setService(intakeData);
            setAnswers({});
            setStep(2);
            return;
          }

          // Fallback if initialSlug matched a category slug
          const matchedCat = catsList.find((c) => c.slug === targetServiceSlug) || null;
          if (matchedCat) {
            setSelectedCategory(matchedCat);
            const activeServices = (matchedCat.services || []).filter((s) => s.isActive !== false);
            if (activeServices.length === 1) {
              const catIntake = await loadServiceIntakeCached(activeServices[0].slug);
              if (cancelled) return;
              if (catIntake) {
                setService(catIntake);
                setAnswers({});
                setStep(2);
                return;
              }
            }
          }
        } else if (initialCategoryParam) {
          const matchedCat = catsList.find((c) => c.slug === initialCategoryParam) || null;
          if (matchedCat) {
            setSelectedCategory(matchedCat);
            const activeServices = (matchedCat.services || []).filter((s) => s.isActive !== false);
            if (activeServices.length === 1) {
              const catIntake = await loadServiceIntakeCached(activeServices[0].slug);
              if (cancelled) return;
              if (catIntake) {
                setService(catIntake);
                setAnswers({});
                setStep(2);
                return;
              }
            }
          }
        }

        // Default: start at Step 1 (Ask for Type of Service first)
        setStep(1);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setErrorMessage(
            activeLang === 'ar'
              ? 'تعذر تحميل تفاصيل الخدمات'
              : activeLang === 'fr'
              ? 'Impossible de charger les services'
              : 'Failed to load service catalog'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [initialSlug, initialCategoryParam, initialServiceParam, initialCommuneParam, rawLang]);

  const handleSelectService = async (cat: CatalogCategory, svcSlug: string) => {
    setStepError(null);
    setSelectedCategory(cat);
    const isSameService = service?.slug === svcSlug;
    if (!isSameService) {
      setAnswers({});
    }
    setIntakeLoading(true);
    try {
      const intakeData = await loadServiceIntakeCached(svcSlug);
      if (!intakeData) {
        setStepError(
          lang === 'ar'
            ? 'هذه الخدمة غير متوفرة حالياً، يرجى اختيار خدمة أخرى.'
            : lang === 'fr'
            ? 'Ce service est indisponible pour le moment.'
            : 'This service is currently unavailable.'
        );
        return;
      }
      setService(intakeData);
      setStep(2);
    } catch {
      setStepError(
        lang === 'ar'
          ? 'تعذر تحميل نموذج الخدمة المختارة'
          : lang === 'fr'
          ? 'Impossible de charger le questionnaire du service'
          : 'Failed to load questions for the selected service'
      );
    } finally {
      setIntakeLoading(false);
    }
  };

  const handleCategoryClick = async (cat: CatalogCategory) => {
    setStepError(null);
    setSelectedCategory(cat);
    const activeServices = (cat.services || []).filter((s) => s.isActive !== false);
    if (activeServices.length === 1) {
      await handleSelectService(cat, activeServices[0].slug);
    } else if (service && !activeServices.some((s) => s.slug === service.slug)) {
      setService(null);
      setAnswers({});
    }
  };

  const handleWilayaChange = async (newWilayaCode: number) => {
    setSelectedWilayaCode(newWilayaCode);
    setWilayaOpen(false);
    setWilayaSearch('');
    try {
      const communesData = await fetchCommunes(newWilayaCode);
      const list: CommuneItem[] = Array.isArray(communesData)
        ? communesData.filter((commune) => commune.isActive !== false)
        : [];
      setCommunes(list);
      if (list.length > 0) {
        const matchedW = wilayas.find((w) => Number(w.code) === Number(newWilayaCode));
        setCommuneId(pickDefaultCommuneId(list, matchedW));
      } else {
        setCommuneId('');
      }
    } catch {
      setCommunes([]);
      setCommuneId('');
    }
  };

  const handleNextFromStep3 = () => {
    if (!selectedWilayaObj || !selectedCommuneObj) {
      setStepError(
        lang === 'ar'
          ? 'يرجى اختيار الولاية والبلدية للمتابعة.'
          : lang === 'fr'
          ? 'Veuillez choisir une wilaya et une commune pour continuer.'
          : 'Choose a wilaya and commune to continue.'
      );
      return;
    }
    setStepError(null);
    setStep(4);
  };

  const totalSelectedPhotos = uploadedPhotos.length + pendingPhotoFiles.length;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (totalSelectedPhotos >= 3) {
      setStepError(t.maxPhotosAlert);
      return;
    }

    const remainingSlots = 3 - totalSelectedPhotos;
    const toProcess = Array.from(files).slice(0, remainingSlots);
    const token = localStorage.getItem('eqdili_token');

    if (!token) {
      // Guest draft: hold local File objects & previews until Step 4 authentication
      const queued = toProcess.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      setPendingPhotoFiles((prev) => [...prev, ...queued]);
      if (photoInputRef.current) photoInputRef.current.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      for (const file of toProcess) {
        const res = await uploadFile(file, 'image', token);
        setUploadedPhotos((prev) => [...prev, res.url]);
      }
    } catch (err: unknown) {
      setStepError(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'خطأ في تحميل الصورة'
            : lang === 'fr'
            ? 'Erreur de téléchargement'
            : 'Error uploading photo'
        )
      );
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const removeUploadedPhoto = (index: number) => {
    setUploadedPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const removePendingPhoto = (index: number) => {
    setPendingPhotoFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleAnswerChange = (fieldName: string, optionValue: AnswerValue) => {
    setStepError(null);
    setAnswers((prev) => ({ ...prev, [fieldName]: optionValue }));
  };

  const schemaProperties = service?.intakeSchema?.properties || {};
  const schemaEntries = sortSchemaEntries(schemaProperties);
  const requiredFields: string[] = Array.isArray(service?.intakeSchema?.required)
    ? service.intakeSchema.required
    : [];

  const handleNextFromStep1 = () => {
    if (!service) {
      setStepError(
        lang === 'ar'
          ? 'يرجى اختيار نوع الخدمة المطلوبة للمتابعة.'
          : lang === 'fr'
          ? 'Veuillez choisir un type de service pour continuer.'
          : 'Please choose a service type to continue.'
      );
      return;
    }
    setStepError(null);
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    const missing = requiredFields.filter((f) => {
      if (!(f in schemaProperties)) return false;
      const val = answers[f];
      return val === undefined || val === null || val === '';
    });

    if (missing.length > 0) {
      setStepError(
        lang === 'ar'
          ? 'يرجى تحديد نوع المشكل والمعلومات المطلوبة أعلاه للمتابعة.'
          : lang === 'fr'
          ? 'Veuillez sélectionner le type de problème et les options requises ci-dessus.'
          : 'Please select the issue type and required options above to continue.'
      );
      return;
    }

    if (schemaEntries.length === 0 && !answers.issue && !problemDetails.trim()) {
      setStepError(
        lang === 'ar'
          ? 'يرجى وصف المشكل أو اختيار نوع العطل للمتابعة.'
          : lang === 'fr'
          ? 'Veuillez sélectionner ou décrire votre problème pour continuer.'
          : 'Please select or describe your issue to continue.'
      );
      return;
    }

    setStepError(null);
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setErrorCode(null);

    if (!service?.slug) {
      setStep(1);
      setStepError(
        lang === 'ar'
          ? 'يرجى اختيار نوع الخدمة أولاً.'
          : lang === 'fr'
          ? 'Veuillez d’abord choisir un type de service.'
          : 'Please choose a service type first.'
      );
      return;
    }

    if (!consentChecked) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى الموافقة على شروط التواصل بخصوص الطلب'
          : lang === 'fr'
          ? 'Veuillez accepter les conditions de contact'
          : 'Please confirm contact consent'
      );
      return;
    }

    if (!selectedWilayaObj || !selectedCommuneObj) {
      setErrorMessage(
        lang === 'ar'
          ? 'يرجى اختيار الولاية والبلدية قبل إرسال الطلب.'
          : lang === 'fr'
          ? 'Veuillez choisir une wilaya et une commune avant de publier.'
          : 'Choose a wilaya and commune before publishing the request.'
      );
      setStep(3);
      return;
    }

    let token = localStorage.getItem('eqdili_token') || undefined;

    if (token) {
      try {
        const currentUser = JSON.parse(localStorage.getItem('eqdili_user') || '{}');
        if (currentUser.role === 'PRO') {
          setErrorMessage(
            lang === 'ar'
              ? 'حساب الحرفي لا يمكنه إرسال طلب زبون. يرجى تسجيل الدخول بحساب زبون.'
              : lang === 'fr'
              ? 'Un compte artisan ne peut pas publier une demande client. Connectez-vous avec un compte client.'
              : 'A Pro account cannot submit a customer request. Sign in with a Customer account.'
          );
          return;
        }
      } catch {
        // The API still enforces account roles if local profile data is unavailable.
      }
    }

    if (!token) {
      if (authMode === 'register') {
        if (!customerName.trim()) {
          setErrorMessage(
            lang === 'ar'
              ? 'يرجى إدخال الاسم الكامل'
              : lang === 'fr'
              ? 'Veuillez entrer votre nom complet'
              : 'Please enter your full name'
          );
          return;
        }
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
        if (authPassword.length < 8) {
          setErrorMessage(
            lang === 'ar'
              ? 'كلمة المرور يجب أن لا تقل عن 8 أحرف'
              : lang === 'fr'
              ? 'Le mot de passe doit contenir au moins 8 caractères'
              : 'Password must be at least 8 characters'
          );
          return;
        }
        if (authPassword !== authConfirmPassword) {
          setErrorMessage(
            lang === 'ar'
              ? 'كلمتا المرور غير متطابقتين'
              : lang === 'fr'
              ? 'Les mots de passe ne correspondent pas'
              : 'Passwords do not match'
          );
          return;
        }
      } else {
        if (!loginIdentifier.trim() || !authPassword) {
          setErrorMessage(
            lang === 'ar'
              ? 'يرجى إدخال البريد أو الهاتف وكلمة المرور'
              : lang === 'fr'
              ? 'Veuillez renseigner votre identifiant et mot de passe'
              : 'Please enter your email or phone and password'
          );
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      if (!token) {
        const authRes =
          authMode === 'register'
            ? await registerUser({
                fullName: customerName.trim(),
                email: customerEmail.trim() || undefined,
                phoneNumber: normalizeAlgerianPhone(customerPhone),
                password: authPassword,
                role: 'CUSTOMER',
                languagePref: lang,
              })
            : await loginUser({
                identifier: loginIdentifier.trim(),
                password: authPassword,
              });

        const issuedToken = authRes?.accessToken || authRes?.token;
        if (!issuedToken) {
          throw new Error(
            lang === 'ar' ? 'فشل التحقق من الحساب' : lang === 'fr' ? 'Échec d’authentification' : 'Authentication failed'
          );
        }

        if (authRes.user?.role === 'PRO' || authRes.user?.role === 'ADMIN') {
          await setAuthSession(issuedToken, authRes.user);
          setErrorMessage(
            lang === 'ar'
              ? 'حساب الحرفي أو المشرف لا يمكنه إرسال طلب زبون. يرجى استخدام حساب زبون.'
              : lang === 'fr'
              ? 'Un compte Artisan ou Admin ne peut pas publier une demande client.'
              : 'Pro or Admin accounts cannot submit customer service requests. Please sign in as a Customer.'
          );
          setSubmitting(false);
          return;
        }

        await setAuthSession(issuedToken, authRes.user);
        setIsAuthenticated(true);
        token = issuedToken;
      }

      // Upload any queued guest photos now that JWT token is ready
      const finalPhotoUrls = [...uploadedPhotos];
      if (pendingPhotoFiles.length > 0 && token) {
        for (const item of pendingPhotoFiles) {
          const uploaded = await uploadFile(item.file, 'image', token);
          finalPhotoUrls.push(uploaded.url);
          URL.revokeObjectURL(item.previewUrl);
        }
        setUploadedPhotos(finalPhotoUrls);
        setPendingPhotoFiles([]);
      }

      // Upload voice memo file if recorded (never fall back to base64 data URIs)
      let finalVoiceUrl: string | undefined = undefined;
      if (audioBlob && token) {
        const voiceFile = new File([audioBlob], 'voice-note.webm', {
          type: audioBlob.type || 'audio/webm',
        });
        const uploadedVoice = await uploadFile(voiceFile, 'audio', token);
        finalVoiceUrl = uploadedVoice.url;
      }

      const urgencyMapped = urgency === 'STANDARD' ? 'TODAY' : urgency;

      const finalResponses: Record<string, AnswerValue> = {
        ...answers,
        ...(problemDetails.trim()
          ? {
              details: problemDetails.trim(),
              ...('issue_description' in schemaProperties
                ? { issue_description: problemDetails.trim() }
                : {}),
            }
          : {}),
      };

      const payload = {
        serviceSlug: service.slug,
        wilayaCode: selectedCommuneObj.wilayaCode,
        communeId: selectedCommuneObj.id,
        addressNotes:
          addressLine.trim() ||
          formatCommuneName(selectedCommuneObj, lang),
        latitude: selectedCommuneObj.latitude,
        longitude: selectedCommuneObj.longitude,
        urgency: urgencyMapped,
        intakeResponses: finalResponses,
        voiceNoteUrl: finalVoiceUrl,
        photoUrls: finalPhotoUrls,
      };

      const res = await createServiceRequest(payload, token);
      setErrorCode(null);
      setSubmissionSuccess(res);
    } catch (err: unknown) {
      const code = getErrorCode(err);
      setErrorCode(code || null);
      if (code === 'EMAIL_NOT_VERIFIED') {
        setErrorMessage(t.emailNotVerifiedAction);
      } else {
        setErrorMessage(
          getErrorMessage(
            err,
            lang === 'ar'
              ? 'خطأ في إنشاء الطلب'
              : lang === 'fr'
              ? 'Erreur lors de la création de la demande'
              : 'Error creating service request'
          )
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const categoryDisplayName = selectedCategory ? formatCategoryName(selectedCategory, lang) : '';
  const serviceDisplayName = service ? formatServiceName(service, lang) : '';
  const activeServiceSlug = service?.slug || '';
  const serviceIcon = getCategoryMaterialIcon(selectedCategory?.slug || activeServiceSlug);
  const suggestedCatSlug = suggestCategorySlugFromProblem(problemDetails);

  const selectedIssueLabel = (() => {
    const parts: string[] = [];
    if (answers.appliance_type) {
      parts.push(formatQuestionOption('appliance_type', answers.appliance_type, lang));
    }
    if (answers.issue_type) {
      parts.push(formatQuestionOption('issue_type', answers.issue_type, lang));
    } else if (answers.system_type) {
      parts.push(formatQuestionOption('system_type', answers.system_type, lang));
    } else if (answers.issue) {
      parts.push(String(answers.issue));
    }
    if (parts.length > 0) return parts.join(' — ');

    const firstAnsweredKey = Object.keys(answers).find((k) => answers[k] !== undefined && answers[k] !== '');
    if (firstAnsweredKey) {
      return formatQuestionOption(firstAnsweredKey, answers[firstAnsweredKey], lang);
    }
    if (problemDetails.trim()) return problemDetails.trim();
    return serviceDisplayName;
  })();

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
            <div className="flex justify-between items-center gap-2">
              <span className="text-text-tertiary shrink-0">{t.orderNumber}</span>
              <span className="font-mono font-bold text-primary truncate">{submissionSuccess.id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-text-tertiary">{t.orderStatus}</span>
              <span className="px-2.5 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-bold">
                {formatStatus(submissionSuccess.status, lang)}
              </span>
            </div>
          </div>

          <div className="w-full mt-6 flex flex-col gap-3">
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

  const selectedCategoryServices = (selectedCategory?.services || []).filter(
    (s) => s.isActive !== false
  );

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Compact Wizard Top Header + 4-Step Progress Stepper */}
      <header className="sticky top-0 md:top-16 z-30 bg-surface-container-lowest shadow-sm">
        <div className="max-w-xl mx-auto px-4 pt-2.5 pb-3">
          {/* Top Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={t.back}
                onClick={() => {
                  setStepError(null);
                  if (step > 1) {
                    setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
                  } else {
                    router.back();
                  }
                }}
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
                {lang === 'ar' ? 'طلب خدمة جديدة' : lang === 'fr' ? 'Nouvelle demande' : 'New Service Request'}
              </span>
            </div>

            {service ? (
              <button
                type="button"
                onClick={() => {
                  setStepError(null);
                  setStep(1);
                }}
                title={lang === 'ar' ? 'تغيير نوع الخدمة' : lang === 'fr' ? 'Changer de service' : 'Change service'}
                className="inline-flex items-center gap-1.5 bg-surface-tint-teal hover:bg-secondary-container/60 text-secondary px-3 py-1.5 rounded-full transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">{serviceIcon}</span>
                <span className="text-xs font-semibold truncate max-w-[150px]">
                  {categoryDisplayName || serviceDisplayName}
                </span>
                <span className="material-symbols-outlined text-[14px]">swap_horiz</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-surface-warm text-text-secondary px-3 py-1.5 rounded-full border border-border-subtle">
                <span className="material-symbols-outlined text-[16px] text-secondary">category</span>
                <span className="text-xs font-semibold">
                  {lang === 'ar' ? 'اختر الخدمة' : lang === 'fr' ? 'Choisir le service' : 'Select Service'}
                </span>
              </div>
            )}
          </div>

          {/* 4-Step Named Progress Bar */}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span className="inline-flex items-center justify-center bg-primary-container text-on-primary px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
              {lang === 'ar' ? `${step} من 4` : `${step} / 4`}
            </span>
            <div className="grid grid-cols-4 gap-1.5 flex-1">
              {[
                { num: 1, label: lang === 'ar' ? 'الخدمة' : lang === 'fr' ? 'Service' : 'Service' },
                { num: 2, label: lang === 'ar' ? 'المشكل' : lang === 'fr' ? 'Problème' : 'Issue' },
                { num: 3, label: lang === 'ar' ? 'الموقع' : lang === 'fr' ? 'Lieu' : 'Location' },
                { num: 4, label: lang === 'ar' ? 'الاتصال' : lang === 'fr' ? 'Contact' : 'Contact' },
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
      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-6 pb-44">
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {(stepError || errorMessage) && (
            <div
              ref={stepErrorRef}
              role="alert"
              className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 shadow-xs border border-error/25"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>{stepError || errorMessage}</span>
              </div>
              {!stepError && errorCode === 'EMAIL_NOT_VERIFIED' && (
                <Link
                  href={`/${lang}/auth/verify-email`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-xs font-bold whitespace-nowrap hover:bg-brand-emerald transition-colors"
                >
                  <span>{t.emailNotVerifiedCta}</span>
                </Link>
              )}
            </div>
          )}
          {/* ---------------- STEP 1: SERVICE CATEGORY / TYPE ---------------- */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-primary">
                  {lang === 'ar'
                    ? 'ما نوع الخدمة التي تحتاجها؟'
                    : lang === 'fr'
                    ? 'Quel type de service recherchez-vous ?'
                    : 'What type of service do you need?'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {lang === 'ar'
                    ? 'اختر التخصص المناسب أولاً لنعرض لك أنواع الأعطال الخاصة به.'
                    : lang === 'fr'
                    ? 'Choisissez d’abord la catégorie pour préciser le type de panne.'
                    : 'Choose the service category first so we can ask about the specific issue.'}
                </p>
              </div>

              {initialProblemParam && (
                <div className="bg-surface-tint-teal border border-secondary/20 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-on-secondary-fixed-variant">
                  <span className="material-symbols-outlined text-secondary text-[18px] shrink-0">edit_note</span>
                  <span>
                    {lang === 'ar'
                      ? `وصفك الأولي: «${initialProblemParam}»`
                      : lang === 'fr'
                      ? `Votre description : « ${initialProblemParam} »`
                      : `Your note: "${initialProblemParam}"`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {categories.map((cat) => {
                  const isCatSelected = selectedCategory?.slug === cat.slug;
                  const isSuggested = suggestedCatSlug === cat.slug && !selectedCategory;
                  const catIcon = getCategoryMaterialIcon(cat.iconName || cat.slug);
                  const catTitle = formatCategoryName(cat, lang);
                  const catDesc = getCategoryDescription(cat.slug, lang);

                  return (
                    <button
                      key={cat.slug}
                      type="button"
                      disabled={intakeLoading}
                      aria-pressed={isCatSelected}
                      onClick={() => handleCategoryClick(cat)}
                      className={`text-start rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60 ${
                        isCatSelected
                          ? 'bg-primary-container text-on-primary border-2 border-primary-container shadow-md'
                          : 'bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-primary-container hover:bg-surface-tint-teal/35 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                            isCatSelected
                              ? 'bg-white/15 text-on-primary'
                              : 'bg-surface-tint-teal text-secondary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[24px]">{catIcon}</span>
                        </div>
                        {isSuggested && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-[10px] font-bold">
                            {lang === 'ar' ? 'مقترح' : lang === 'fr' ? 'Suggéré' : 'Suggested'}
                          </span>
                        )}
                        {isCatSelected && (
                          <span
                            className="material-symbols-outlined text-[22px] text-amber-star"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            check_circle
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-base font-bold leading-snug">{catTitle}</div>
                        {catDesc && (
                          <p
                            className={`text-xs mt-1 leading-relaxed ${
                              isCatSelected ? 'text-on-primary/85' : 'text-text-secondary'
                            }`}
                          >
                            {catDesc}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sub-services selector if a category has multiple services */}
              {selectedCategory && selectedCategoryServices.length > 1 && (
                <div className="space-y-2.5 pt-2">
                  <label className="block text-sm font-bold text-primary">
                    {lang === 'ar'
                      ? 'اختر الخدمة المحددة ضمن هذه الفئة'
                      : lang === 'fr'
                      ? 'Choisissez la prestation précise'
                      : 'Select the specific service in this category'}
                  </label>
                  <div className="grid grid-cols-1 gap-2.5">
                    {selectedCategoryServices.map((svc) => {
                      const selected = service?.slug === svc.slug;
                      return (
                        <button
                          key={svc.slug}
                          type="button"
                          disabled={intakeLoading}
                          onClick={() => handleSelectService(selectedCategory, svc.slug)}
                          className={`min-h-[52px] w-full px-4 py-3 rounded-xl flex items-center justify-between transition-all cursor-pointer ${
                            selected
                              ? 'bg-primary-container text-on-primary border-2 border-primary-container shadow-sm'
                              : 'bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-primary-container'
                          }`}
                        >
                          <span className="text-[15px] font-semibold text-start">
                            {formatServiceName(svc, lang)}
                          </span>
                          <span className="material-symbols-outlined text-[20px]">
                            {lang === 'ar' ? 'chevron_left' : 'chevron_right'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {intakeLoading && (
                <div className="flex items-center justify-center gap-2 py-2 text-xs font-semibold text-secondary">
                  <div className="w-4 h-4 border-2 border-secondary border-t-transparent rounded-full animate-spin" />
                  <span>
                    {lang === 'ar'
                      ? 'جاري تحميل خيارات المشكل...'
                      : lang === 'fr'
                      ? 'Chargement des options...'
                      : 'Loading issue options...'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* ---------------- STEP 2: ISSUE TYPE IN SELECTED CATEGORY ---------------- */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Selected Category Banner */}
              <div className="bg-surface-container-lowest rounded-xl border border-border-subtle px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">{serviceIcon}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-text-tertiary">
                      {lang === 'ar' ? 'نوع الخدمة المختار' : lang === 'fr' ? 'Catégorie choisie' : 'Selected service'}
                    </p>
                    <p className="text-sm font-bold text-primary truncate">
                      {categoryDisplayName || serviceDisplayName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setStep(1);
                  }}
                  className="shrink-0 text-xs font-semibold text-secondary hover:text-brand-emerald px-2.5 py-1.5 rounded-lg hover:bg-surface-tint-teal transition-colors cursor-pointer"
                >
                  {lang === 'ar' ? 'تغيير' : lang === 'fr' ? 'Changer' : 'Change'}
                </button>
              </div>

              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-primary">
                  {lang === 'ar'
                    ? 'ما هو نوع المشكل؟'
                    : lang === 'fr'
                    ? 'Quel est le type de problème ?'
                    : 'What is the type of issue?'}
                </h1>
                <p className="mt-1 text-sm text-text-secondary">
                  {lang === 'ar'
                    ? 'حدد نوع العطل في هذه الفئة باه نبعثولك الحرفي المناسب ليك.'
                    : lang === 'fr'
                    ? 'Précisez la panne dans cette catégorie pour trouver l’artisan adapté.'
                    : 'Choose the issue type in this category so we match the right specialist.'}
                </p>
              </div>

              {/* Dynamic Schema Questions */}
              {schemaEntries.length > 0 && (
                <div className="space-y-4">
                  {schemaEntries.map(([fieldName, prop]: [string, IntakeSchemaProperty]) => {
                    if (fieldName === 'issue_description') {
                      return null;
                    }
                    const isRequired = requiredFields.includes(fieldName);
                    const isMissing =
                      Boolean(stepError) &&
                      isRequired &&
                      (answers[fieldName] === undefined ||
                        answers[fieldName] === null ||
                        answers[fieldName] === '');

                    return (
                      <div key={fieldName} className="space-y-2.5">
                        <label className="flex items-center gap-1.5 text-sm font-bold text-primary">
                          <span>{formatQuestionTitle(prop, fieldName, lang)}</span>
                          {isRequired && <span className="text-error text-xs">*</span>}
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
                                      : isMissing
                                      ? 'bg-surface-container-lowest text-on-surface border border-error/50 hover:border-primary-container'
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
                        ) : prop.type === 'boolean' ? (
                          <div className="grid grid-cols-2 gap-2.5">
                            {[true, false].map((boolVal) => {
                              const selected = answers[fieldName] === boolVal;
                              return (
                                <button
                                  key={String(boolVal)}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => handleAnswerChange(fieldName, boolVal)}
                                  className={`min-h-[48px] w-full px-4 py-2.5 rounded-xl flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer ${
                                    selected
                                      ? 'bg-primary-container text-on-primary border-2 border-primary-container shadow-sm'
                                      : 'bg-surface-container-lowest text-on-surface border border-border-subtle hover:border-primary-container'
                                  }`}
                                >
                                  <span className="text-sm font-semibold">
                                    {formatQuestionOption(fieldName, boolVal, lang)}
                                  </span>
                                  <span
                                    className={`material-symbols-outlined text-[18px] ${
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
                            value={typeof answers[fieldName] === 'string' ? answers[fieldName] : ''}
                            onChange={(e) => handleAnswerChange(fieldName, e.target.value)}
                            className="w-full min-h-[48px] rounded-xl bg-surface-container-lowest border border-border-strong px-4 py-2.5 text-sm outline-none focus:border-primary-container"
                          />
                        )}
                      </div>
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
                  onChange={(e) => {
                    setStepError(null);
                    setProblemDetails(e.target.value);
                  }}
                  placeholder={
                    lang === 'ar'
                      ? 'اشرح تفاصيل إضافية للحرفي إذا وجدت...'
                      : lang === 'fr'
                      ? 'Ajoutez des précisions si nécessaire...'
                      : 'Add any helpful details for the artisan...'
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
                    disabled={uploadingPhoto || totalSelectedPhotos >= 3}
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
                      {lang === 'ar' ? `حتى 3 صور (${totalSelectedPhotos}/3)` : `${totalSelectedPhotos}/3`}
                    </span>
                  </div>
                </label>

                {totalSelectedPhotos > 0 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {uploadedPhotos.map((url, idx) => (
                      <div key={`uploaded-${idx}`} className="relative h-24 rounded-xl overflow-hidden border border-border-subtle">
                        <Image src={getFileUrl(url)} alt={`upload-${idx}`} fill sizes="200px" unoptimized className="object-cover" />
                        <button
                          type="button"
                          onClick={() => removeUploadedPhoto(idx)}
                          aria-label="Remove photo"
                          className="absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-forest-dark/80 text-white flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">close</span>
                        </button>
                      </div>
                    ))}
                    {pendingPhotoFiles.map((item, idx) => (
                      <div key={`pending-${idx}`} className="relative h-24 rounded-xl overflow-hidden border border-border-subtle">
                        <Image src={item.previewUrl} alt={`pending-${idx}`} fill sizes="200px" unoptimized className="object-cover" />
                        <button
                          type="button"
                          onClick={() => removePendingPhoto(idx)}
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

          {/* ---------------- STEP 3: LOCATION & URGENCY ---------------- */}
          {step === 3 && (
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
                      {selectedWilayaObj
                        ? formatWilayaName(selectedWilayaObj, lang)
                        : lang === 'ar'
                        ? 'اختر الولاية'
                        : lang === 'fr'
                        ? 'Choisir une wilaya'
                        : 'Choose a wilaya'}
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
                        placeholder={
                          lang === 'ar'
                            ? 'ابحث عن الولاية...'
                            : lang === 'fr'
                            ? 'Rechercher une wilaya...'
                            : 'Search wilaya...'
                        }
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
                        placeholder={
                          lang === 'ar'
                            ? 'ابحث عن البلدية...'
                            : lang === 'fr'
                            ? 'Rechercher une commune...'
                            : 'Search commune...'
                        }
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
                      desc:
                        lang === 'ar'
                          ? 'مناسب خلال اليومين القادمين'
                          : lang === 'fr'
                          ? 'Intervention standard sous 48 heures'
                          : 'Standard intervention within 48 hours',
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

          {/* ---------------- STEP 4: REVIEW & CONTACT ---------------- */}
          {step === 4 && (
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
                </div>

                <div className="divide-y divide-border-subtle text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">
                        {lang === 'ar' ? 'نوع الخدمة' : lang === 'fr' ? 'Type de service' : 'Service Type'}
                      </span>
                      <span className="font-medium text-on-surface">
                        {categoryDisplayName || serviceDisplayName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : lang === 'fr' ? 'Modifier' : 'Edit'}
                    </button>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">
                        {lang === 'ar' ? 'المشكل' : lang === 'fr' ? 'Problème' : 'Issue'}
                      </span>
                      <span className="font-medium text-on-surface">{selectedIssueLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : lang === 'fr' ? 'Modifier' : 'Edit'}
                    </button>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">
                        {lang === 'ar' ? 'البلدية' : lang === 'fr' ? 'Commune' : 'Commune'}
                      </span>
                      <span className="font-medium text-on-surface">
                        {selectedCommuneObj ? formatCommuneName(selectedCommuneObj, lang) : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : lang === 'fr' ? 'Modifier' : 'Edit'}
                    </button>
                  </div>

                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-text-tertiary">
                        {lang === 'ar' ? 'الاستعجال' : lang === 'fr' ? 'Urgence' : 'Urgency'}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="w-2 h-2 rounded-full bg-amber-star" />
                        <span className="font-medium text-on-surface">
                          {urgency === 'EMERGENCY'
                            ? lang === 'ar'
                              ? 'عاجل اليوم'
                              : lang === 'fr'
                              ? 'Urgent (Aujourd’hui)'
                              : 'Urgent (Today)'
                            : urgency === 'STANDARD'
                            ? lang === 'ar'
                              ? 'خلال 48 ساعة'
                              : lang === 'fr'
                              ? 'Sous 48h'
                              : 'Within 48h'
                            : lang === 'ar'
                            ? 'مرن'
                            : lang === 'fr'
                            ? 'Flexible'
                            : 'Flexible'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                    >
                      {lang === 'ar' ? 'تعديل' : lang === 'fr' ? 'Modifier' : 'Edit'}
                    </button>
                  </div>

                  {(totalSelectedPhotos > 0 || base64Audio) && (
                    <div className="pt-2.5 flex items-center justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="text-[11px] text-text-tertiary">
                          {lang === 'ar' ? 'المرفقات' : lang === 'fr' ? 'Pièces jointes' : 'Attachments'}
                        </span>
                        <div className="flex items-center gap-3 mt-0.5 text-xs font-medium text-on-surface">
                          {totalSelectedPhotos > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[16px] text-text-secondary">photo_library</span>
                              {totalSelectedPhotos} {lang === 'ar' ? 'صور' : 'photos'}
                            </span>
                          )}
                          {base64Audio && (
                            <span className="inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[16px] text-text-secondary">mic</span>
                              {lang === 'ar' ? 'رسالة صوتية' : lang === 'fr' ? 'Mémo vocal' : 'Voice memo'}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="text-xs font-semibold text-secondary hover:text-brand-emerald px-2 py-1 rounded-lg hover:bg-surface-tint-teal cursor-pointer"
                      >
                        {lang === 'ar' ? 'تعديل' : lang === 'fr' ? 'Modifier' : 'Edit'}
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Contact & Quick Auth Section (Option A) */}
              <section className="bg-surface-container-lowest rounded-xl p-4 border border-border-subtle shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary-container text-[20px]">contact_phone</span>
                    <h2 className="text-base font-bold text-on-surface">
                      {isAuthenticated
                        ? lang === 'ar'
                          ? 'بيانات الاتصال'
                          : lang === 'fr'
                          ? 'Coordonnées'
                          : 'Contact Details'
                        : lang === 'ar'
                        ? 'أنشئ حساباً أو سجّل الدخول لإرسال الطلب'
                        : lang === 'fr'
                        ? 'Créez un compte ou connectez-vous pour publier'
                        : 'Create an account or sign in to publish'}
                    </h2>
                  </div>
                </div>

                {!isAuthenticated ? (
                  <div className="space-y-4">
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {lang === 'ar'
                        ? 'يتم حفظ جميع إجاباتك ومرفقاتك. أنشئ حسابك بسرعة لتتمكن من متابعة عروض الحرفيين.'
                        : lang === 'fr'
                        ? 'Toutes vos réponses sont conservées. Créez votre compte ou connectez-vous pour suivre les devis.'
                        : 'Your answers and attachments are saved. Create a quick account or sign in to track artisan quotes.'}
                    </p>

                    <div className="grid grid-cols-2 p-1 bg-surface-subtle rounded-xl gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setErrorMessage(null);
                        }}
                        className={`min-h-[40px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          authMode === 'register'
                            ? 'bg-surface-canvas text-primary shadow-xs'
                            : 'text-text-secondary hover:text-primary'
                        }`}
                      >
                        {t.signup}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setErrorMessage(null);
                        }}
                        className={`min-h-[40px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          authMode === 'login'
                            ? 'bg-surface-canvas text-primary shadow-xs'
                            : 'text-text-secondary hover:text-primary'
                        }`}
                      >
                        {t.login}
                      </button>
                    </div>

                    <GoogleAuthButton
                      lang={lang}
                      role="CUSTOMER"
                      preventRedirect={true}
                      onSuccess={(u) => {
                        setIsAuthenticated(true);
                        if (u?.fullName) setCustomerName(u.fullName);
                        if (u?.phoneNumber) {
                          setCustomerPhone(String(u.phoneNumber).replace(/^\+213/, ''));
                        }
                        setErrorMessage(null);
                      }}
                      onError={(msg) => setErrorMessage(msg)}
                    />

                    <div className="relative flex items-center justify-center my-2">
                      <div className="w-full h-px bg-border-subtle" />
                      <span className="absolute bg-surface-container-lowest px-3 text-[11px] font-medium text-text-tertiary">
                        {lang === 'ar' ? 'أو' : lang === 'fr' ? 'ou' : 'or'}
                      </span>
                    </div>

                    {authMode === 'register' ? (
                      <>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-on-surface" htmlFor="customer-name">
                            {t.fullNameLabel} <span className="text-error">*</span>
                          </label>
                          <input
                            id="customer-name"
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder={lang === 'ar' ? 'مثال: أمين بن علي' : 'Amine Benali'}
                            className="w-full min-h-[46px] px-4 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface placeholder:text-text-tertiary focus:ring-2 focus:ring-primary-container focus:border-primary-container outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-on-surface" htmlFor="phone-number">
                            {t.phoneLabel} <span className="text-error">*</span>
                          </label>
                          <div
                            dir="ltr"
                            className="flex items-stretch min-h-[46px] rounded-lg border border-border-strong bg-surface-container-lowest overflow-hidden focus-within:ring-2 focus-within:ring-primary-container focus-within:border-primary-container"
                          >
                            <div className="flex items-center gap-1.5 px-3 bg-surface-subtle border-r border-border-subtle text-primary-container font-bold text-sm shrink-0">
                              <span>+213</span>
                            </div>
                            <input
                              id="phone-number"
                              type="tel"
                              inputMode="numeric"
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="6XX XX XX XX"
                              className="flex-1 min-h-[46px] px-3.5 border-0 bg-transparent text-sm text-on-surface placeholder:text-text-tertiary focus:ring-0 outline-none ltr-override"
                            />
                          </div>
                          <p className="text-[11px] text-text-secondary flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px] text-secondary">info</span>
                            <span>
                              {lang === 'ar'
                                ? 'أدخل رقم موبيليس، جيزي، أو أوريدو (9 أرقام بعد +213)'
                                : lang === 'fr'
                                ? 'Numéro Mobilis, Djezzy ou Ooredoo (9 chiffres)'
                                : 'Mobilis, Djezzy, or Ooredoo mobile number (9 digits)'}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-on-surface" htmlFor="customer-email">
                            {lang === 'ar'
                              ? 'البريد الإلكتروني (اختياري)'
                              : lang === 'fr'
                              ? 'Adresse e-mail (optionnel)'
                              : 'Email Address (optional)'}
                          </label>
                          <input
                            id="customer-email"
                            type="email"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            placeholder="amine@example.com"
                            className="w-full min-h-[46px] px-4 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface placeholder:text-text-tertiary focus:ring-2 focus:ring-primary-container focus:border-primary-container outline-none ltr-override"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-on-surface" htmlFor="wizard-password">
                              {t.passwordLabel} <span className="text-error">*</span>
                            </label>
                            <div className="relative flex items-center">
                              <input
                                id="wizard-password"
                                type={showAuthPassword ? 'text' : 'password'}
                                minLength={8}
                                value={authPassword}
                                onChange={(e) => setAuthPassword(e.target.value)}
                                placeholder={lang === 'ar' ? '8 أحرف على الأقل' : lang === 'fr' ? 'Min. 8 caractères' : 'Min. 8 characters'}
                                className="w-full min-h-[46px] ps-3.5 pe-10 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface outline-none focus:border-primary-container"
                              />
                              <button
                                type="button"
                                onClick={() => setShowAuthPassword(!showAuthPassword)}
                                className="absolute end-2 p-1.5 text-text-tertiary cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {showAuthPassword ? 'visibility_off' : 'visibility'}
                                </span>
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-on-surface" htmlFor="wizard-confirm-password">
                              {t.confirmPassword} <span className="text-error">*</span>
                            </label>
                            <input
                              id="wizard-confirm-password"
                              type={showAuthPassword ? 'text' : 'password'}
                              minLength={8}
                              value={authConfirmPassword}
                              onChange={(e) => setAuthConfirmPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full min-h-[46px] px-3.5 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface outline-none focus:border-primary-container"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-on-surface" htmlFor="wizard-login-id">
                            {t.emailOrPhoneLabel}
                          </label>
                          <input
                            id="wizard-login-id"
                            type="text"
                            value={loginIdentifier}
                            onChange={(e) => setLoginIdentifier(e.target.value)}
                            placeholder="0661234567 / amine@example.com"
                            className="w-full min-h-[46px] px-4 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface outline-none focus:border-primary-container ltr-override"
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-semibold text-on-surface" htmlFor="wizard-login-pw">
                            {t.passwordLabel}
                          </label>
                          <div className="relative flex items-center">
                            <input
                              id="wizard-login-pw"
                              type={showAuthPassword ? 'text' : 'password'}
                              value={authPassword}
                              onChange={(e) => setAuthPassword(e.target.value)}
                              placeholder="••••••••"
                              className="w-full min-h-[46px] ps-4 pe-10 rounded-lg border border-border-strong bg-surface-container-lowest text-sm text-on-surface outline-none focus:border-primary-container"
                            />
                            <button
                              type="button"
                              onClick={() => setShowAuthPassword(!showAuthPassword)}
                              className="absolute end-2 p-1.5 text-text-tertiary cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {showAuthPassword ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-surface-warm border border-border-subtle flex items-center justify-between">
                    <div>
                      <p className="text-xs text-text-tertiary">
                        {lang === 'ar' ? 'الحساب المسجل' : lang === 'fr' ? 'Compte connecté' : 'Signed-in account'}
                      </p>
                      <p className="text-sm font-bold text-primary">{customerName}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-xs font-semibold">
                      {lang === 'ar' ? 'مسجّل الدخول' : lang === 'fr' ? 'Connecté' : 'Signed in'}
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
                        : lang === 'fr'
                        ? 'Des artisans vérifiés près de chez vous envoient jusqu’à 3–4 devis.'
                        : 'Verified artisans nearby send up to 3–4 clear price quotes.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0 font-bold">2</span>
                    <span>
                      {lang === 'ar'
                        ? 'تقارن الأسعار وتقييمات الزبائن السابقين بكل هدوء وشفافية.'
                        : lang === 'fr'
                        ? 'Vous comparez les prix et avis en toute transparence.'
                        : 'You compare prices and verified neighbor reviews transparently.'}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0 font-bold">3</span>
                    <span>
                      {lang === 'ar'
                        ? 'تختار الحرفي المناسب لك، وعندها فقط يظهر رقم هاتفك للتواصل المباشر.'
                        : lang === 'fr'
                        ? 'Vous choisissez votre artisan, et votre numéro est alors partagé.'
                        : 'Only once you choose an artisan is your phone number shared.'}
                    </span>
                  </li>
                </ul>
              </section>

              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                    <span>{errorMessage}</span>
                  </div>
                  {errorCode === 'EMAIL_NOT_VERIFIED' && (
                    <Link
                      href={`/${lang}/auth/verify-email`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-xs font-bold whitespace-nowrap hover:bg-brand-emerald transition-colors"
                    >
                      <span>{t.emailNotVerifiedCta}</span>
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Fixed Bottom Action Bar */}
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest/95 backdrop-blur-sm border-t border-border-subtle shadow-[0_-4px_16px_rgba(11,59,72,0.06)]">
            <div className="max-w-xl mx-auto px-4 pt-2.5 pb-4 flex flex-col gap-2">
              {step === 1 && service && (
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
                    onClick={handleNextFromStep1}
                    disabled={intakeLoading}
                    className="w-full min-h-[50px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <span>
                      {lang === 'ar'
                        ? 'التالي: نوع المشكل'
                        : lang === 'fr'
                        ? 'Suivant : Type de problème'
                        : 'Next: Issue Type'}
                    </span>
                    <span className="material-symbols-outlined text-[20px]">
                      {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                    </span>
                  </button>
                </>
              )}
              {step === 1 && !service && (
                <p className="text-center text-xs text-text-secondary py-1.5">
                  {lang === 'ar'
                    ? 'اختر الخدمة المناسبة أعلاه للمتابعة مجاناً'
                    : lang === 'fr'
                    ? 'Sélectionnez une catégorie ci-dessus pour continuer'
                    : 'Select a service category above to continue'}
                </p>
              )}

              {step === 2 && (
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
                    onClick={handleNextFromStep2}
                    className="w-full min-h-[50px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <span>{lang === 'ar' ? 'التالي: الموقع' : lang === 'fr' ? 'Suivant : Lieu' : 'Next: Location'}</span>
                    <span className="material-symbols-outlined text-[20px]">
                      {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                    </span>
                  </button>
                </>
              )}

              {step === 3 && (
                <button
                  type="button"
                  onClick={handleNextFromStep3}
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

              {step === 4 && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[52px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary font-semibold text-[15px] flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {submitting
                      ? t.submitting
                      : !isAuthenticated
                      ? authMode === 'register'
                        ? lang === 'ar'
                          ? 'إنشاء الحساب وإرسال الطلب'
                          : lang === 'fr'
                          ? 'Créer mon compte et publier'
                          : 'Create Account & Publish Request'
                        : lang === 'ar'
                        ? 'تسجيل الدخول وإرسال الطلب'
                        : lang === 'fr'
                        ? 'Se connecter et publier'
                        : 'Sign In & Publish Request'
                      : t.submitRequest}
                  </span>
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
