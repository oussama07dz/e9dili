'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  isRtlLang,
  formatWilayaName,
  formatCommuneName,
  formatServiceName,
} from '@/lib/translations';
import {
  registerUser,
  uploadFile,
  updateProProfile,
  submitKyc,
  fetchWilayas,
  fetchCommunes,
  fetchServices,
  setAuthSession,
} from '@/lib/api';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import {
  User,
  Building2,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  UploadCloud,
  Award,
  Zap,
  MapPin,
  Wrench,
  Check,
  Flame,
  Refrigerator,
  Sparkles,
} from 'lucide-react';

function ProRegisterContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  const isRtl = isRtlLang(lang);
  const redirectUrl = searchParams.get('redirect') || `/${lang}/pro`;

  // Multi-step state: 1 = Profil, 2 = Téléphone & Métier, 3 = Zone, 4 = Vérification
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isGoogleAuthed, setIsGoogleAuthed] = useState(false);

  // Mode: individual pro vs company / agency
  const [accountType, setAccountType] = useState<'individual' | 'company'>('individual');

  // Geographic data
  const [wilayas, setWilayas] = useState<any[]>([]);
  const [communes, setCommunes] = useState<any[]>([]);
  const [servicesList, setServicesList] = useState<any[]>([]);

  // Shared Form state
  const [selectedWilaya, setSelectedWilaya] = useState<number>(7); // Default Biskra
  const [selectedCommune, setSelectedCommune] = useState<number>(1);
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string>('reparation-plomberie');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Individual Form fields
  const [indName, setIndName] = useState('');
  const [indEmail, setIndEmail] = useState('');
  const [indPhone, setIndPhone] = useState('');
  const [indIdFileUrl, setIndIdFileUrl] = useState<string>('');
  const [indIdFileName, setIndIdFileName] = useState<string>('');
  const [indAgree, setIndAgree] = useState(false);

  // Company Form fields
  const [compName, setCompName] = useState('');
  const [compTaxId, setCompTaxId] = useState('');
  const [compTeamSize, setCompTeamSize] = useState('1-5');
  const [compEmail, setCompEmail] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compRepName, setCompRepName] = useState('');
  const [compRepRole, setCompRepRole] = useState('Gérant / Directeur');
  const [compRcFileUrl, setCompRcFileUrl] = useState<string>('');
  const [compRcFileName, setCompRcFileName] = useState<string>('');
  const [compAgree, setCompAgree] = useState(false);

  // Status
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step definitions
  const steps = [
    {
      number: 1,
      title: lang === 'ar' ? 'نوع الحساب والهوية' : lang === 'fr' ? 'Profil & Compte' : 'Profile & Account',
      desc: lang === 'ar' ? 'الهوية وبيانات الدخول' : lang === 'fr' ? 'Structure et identifiants' : 'Identity & credentials',
    },
    {
      number: 2,
      title: lang === 'ar' ? 'الهاتف والمهنة' : lang === 'fr' ? 'Téléphone & Métier' : 'Phone & Trade',
      desc: lang === 'ar' ? 'رقم الاتصال والتخصص' : lang === 'fr' ? 'Mobile pro et spécialité' : 'Pro mobile & trade',
    },
    {
      number: 3,
      title: lang === 'ar' ? 'المنطقة ونطاق العمل' : lang === 'fr' ? 'Zone & Rayon' : 'Location & Radius',
      desc: lang === 'ar' ? 'الولاية والبلدية' : lang === 'fr' ? 'Où vous intervenez' : 'Where you operate',
    },
    {
      number: 4,
      title: lang === 'ar' ? 'التوثيق والتأكيد' : lang === 'fr' ? 'Vérification & KYC' : 'Verification & KYC',
      desc: lang === 'ar' ? 'الوثائق والبدء' : lang === 'fr' ? 'Documents et finalisation' : 'Documents & finalize',
    },
  ];

  // Check if user is already logged in (e.g. customer upgrading to pro)
  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    const savedUserStr = localStorage.getItem('eqdili_user');
    if (savedToken && savedUserStr) {
      try {
        const savedUser = JSON.parse(savedUserStr);
        // Only redirect to pro portal if proProfile already has a selected commune/wilaya
        if (savedUser.role === 'PRO' && savedUser.proProfile?.communeId) {
          router.push(`/${lang}/pro`);
          return;
        }
        if (savedUser.fullName) setIndName(savedUser.fullName);
        if (savedUser.email) setIndEmail(savedUser.email);
        if (savedUser.phoneNumber) setIndPhone(savedUser.phoneNumber);
        setIsGoogleAuthed(true);
        setCurrentStep(2);
      } catch (e) {
        // ignore
      }
    }
  }, [lang, router]);

  // Load Wilayas & Services
  useEffect(() => {
    async function loadData() {
      try {
        const [wList, sList] = await Promise.all([
          fetchWilayas(false),
          fetchServices(),
        ]);
        if (Array.isArray(wList) && wList.length > 0) {
          setWilayas(wList);
          const defaultW = wList.find((w: any) => w.isActive) || wList[0];
          if (defaultW) setSelectedWilaya(defaultW.code);
        }
        if (Array.isArray(sList) && sList.length > 0) {
          setServicesList(sList);
          setSelectedServiceSlug(sList[0].slug);
        }
      } catch (err) {
        console.error('Error loading initial data:', err);
      }
    }
    loadData();
  }, []);

  // Load Communes when selectedWilaya changes
  useEffect(() => {
    async function loadCommunes() {
      if (!selectedWilaya) return;
      try {
        const cList = await fetchCommunes(selectedWilaya);
        if (Array.isArray(cList) && cList.length > 0) {
          setCommunes(cList);
          setSelectedCommune(cList[0].id);
        } else {
          setCommunes([]);
        }
      } catch (err) {
        console.error('Error loading communes:', err);
      }
    }
    loadCommunes();
  }, [selectedWilaya]);

  // Handle document uploads
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'individual' | 'company',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploadingDoc(true);
    try {
      const uploadType = file.type.startsWith('image/') ? 'image' : 'document';
      const res = await uploadFile(file, uploadType);
      if (type === 'individual') {
        setIndIdFileUrl(res.url);
        setIndIdFileName(file.name);
      } else {
        setCompRcFileUrl(res.url);
        setCompRcFileName(file.name);
      }
    } catch (err: any) {
      setError(err.message || (lang === 'ar' ? 'فشل تحميل الملف' : lang === 'fr' ? 'Échec du téléversement du fichier' : 'File upload failed'));
    } finally {
      setUploadingDoc(false);
    }
  };

  // Step Validation
  const validateStep = (step: number): boolean => {
    setError(null);
    const isCompany = accountType === 'company';

    if (step === 1) {
      if (isGoogleAuthed) return true;

      const fullName = isCompany ? compRepName.trim() : indName.trim();
      const email = isCompany ? compEmail.trim() : indEmail.trim();

      if (isCompany && !compName.trim()) {
        setError(lang === 'ar' ? 'يرجى إدخال اسم الشركة أو المؤسسة' : lang === 'fr' ? 'Veuillez saisir le nom de l\'entreprise' : 'Please enter company or business name');
        return false;
      }

      if (!fullName) {
        setError(
          isCompany
            ? (lang === 'ar' ? 'يرجى إدخال اسم ممثل الشركة' : lang === 'fr' ? 'Veuillez saisir le nom du représentant' : 'Please enter representative name')
            : (lang === 'ar' ? 'يرجى إدخال اسمك الكامل' : lang === 'fr' ? 'Veuillez renseigner votre nom complet' : 'Please enter your full name'),
        );
        return false;
      }

      if (!email) {
        setError(lang === 'ar' ? 'يرجى إدخال البريد الإلكتروني' : lang === 'fr' ? 'Veuillez renseigner un e-mail' : 'Please enter an email address');
        return false;
      }

      if (password.length < 6) {
        setError(lang === 'ar' ? 'كلمة المرور يجب أن لا تقل عن 6 أحرف' : lang === 'fr' ? 'Le mot de passe doit comporter au moins 6 caractères' : 'Password must be at least 6 characters');
        return false;
      }

      if (password !== confirmPassword) {
        setError(lang === 'ar' ? 'كلمتا المرور غير متطابقتين' : lang === 'fr' ? 'Les mots de passe ne correspondent pas' : 'Passwords do not match');
        return false;
      }

      return true;
    }

    if (step === 2) {
      const phone = isCompany ? compPhone.trim() : indPhone.trim();
      if (!phone || phone.replace(/\D/g, '').length < 9) {
        setError(
          lang === 'ar'
            ? 'يرجى إدخال رقم هاتف محمول صحيح (مثال: 0661234567)'
            : lang === 'fr'
            ? 'Veuillez renseigner un numéro de téléphone mobile valide (ex: 0661234567)'
            : 'Please enter a valid mobile number (e.g. 0661234567)',
        );
        return false;
      }

      if (!selectedServiceSlug) {
        setError(lang === 'ar' ? 'يرجى اختيار مهنتك الأساسية' : lang === 'fr' ? 'Veuillez choisir votre spécialité principale' : 'Please select your primary trade');
        return false;
      }
      return true;
    }

    if (step === 3) {
      if (!selectedWilaya) {
        setError(lang === 'ar' ? 'يرجى اختيار الولاية' : lang === 'fr' ? 'Veuillez choisir la wilaya' : 'Please select a wilaya');
        return false;
      }
      if (!selectedCommune) {
        setError(lang === 'ar' ? 'يرجى اختيار البلدية' : lang === 'fr' ? 'Veuillez choisir la commune' : 'Please select a commune');
        return false;
      }
      return true;
    }

    return true;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 4));
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    setError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Final Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      return;
    }

    const isCompany = accountType === 'company';
    const fullName = isCompany ? compRepName.trim() : indName.trim();
    const email = isCompany ? compEmail.trim() : indEmail.trim();
    const phone = isCompany ? compPhone.trim() : indPhone.trim();
    const businessName = isCompany
      ? compName.trim()
      : `${fullName} (${formatServiceName(servicesList.find((s) => s.slug === selectedServiceSlug), lang) || (lang === 'ar' ? 'حرفي' : lang === 'fr' ? 'Artisan' : 'Technician')})`;
    const agree = isCompany ? compAgree : indAgree;
    const documentUrl = isCompany ? compRcFileUrl : indIdFileUrl;

    if (!agree) {
      setError(
        lang === 'ar'
          ? 'يرجى الموافقة على شروط الاستخدام ومعايير الجودة للمتابعة'
          : lang === 'fr'
          ? 'Veuillez accepter les conditions d\'utilisation et la charte de qualité'
          : 'Please accept the terms of service and quality charter to continue',
      );
      return;
    }

    setLoading(true);
    try {
      let token = localStorage.getItem('eqdili_token');

      // If user registered manually (not through Google)
      if (!isGoogleAuthed) {
        const regRes = await registerUser({
          fullName,
          email: email || undefined,
          phoneNumber: phone || undefined,
          password,
          role: 'PRO',
          languagePref: lang,
        });

        token = regRes.accessToken || regRes.token;
        if (!token) {
          throw new Error(lang === 'ar' ? 'فشل إنشاء الحساب' : lang === 'fr' ? 'Échec de création du compte' : 'Account creation failed');
        }
        setAuthSession(token, { ...regRes.user, role: 'PRO' });
      }

      if (!token) {
        throw new Error(
          lang === 'ar'
            ? 'جلسة منتهية، يرجى تسجيل الدخول مجدداً'
            : lang === 'fr'
            ? 'Session expirée, veuillez vous reconnecter.'
            : 'Session expired, please sign in again.',
        );
      }

      // Initialize or Update ProProfile with Trade, Geography and Phone
      let updatedProProfileData: any = null;
      try {
        const serviceObj = servicesList.find((s) => s.slug === selectedServiceSlug) || { slug: selectedServiceSlug, nameFr: selectedServiceSlug };
        const communeObj = communes.find((c) => c.id === selectedCommune);
        const localizedServiceName = formatServiceName(serviceObj, lang);
        const localizedCommuneName = formatCommuneName(communeObj, lang) || (lang === 'ar' ? 'الجزائر' : 'Algérie');

        const bioText = isCompany
          ? (lang === 'ar'
              ? `${compName} - فريق من ${compTeamSize} فنيين مؤهلين. السجل التجاري: ${compTaxId || 'قيد الإجراء'}.`
              : lang === 'fr'
              ? `${compName} - Équipe de ${compTeamSize} techniciens qualifiés. RC: ${compTaxId || 'En cours'}.`
              : `${compName} - Team of ${compTeamSize} qualified technicians. CR: ${compTaxId || 'In progress'}.`)
          : (lang === 'ar'
              ? `حرفي مؤهل في ${localizedServiceName} بـ ${localizedCommuneName}.`
              : lang === 'fr'
              ? `Artisan qualifié en ${localizedServiceName} à ${localizedCommuneName}.`
              : `Qualified technician in ${localizedServiceName} in ${localizedCommuneName}.`);

        updatedProProfileData = await updateProProfile(
          {
            businessName,
            bio: bioText,
            phoneNumber: phone,
            wilayaCode: Number(selectedWilaya),
            communeId: Number(selectedCommune),
            serviceSlugs: [selectedServiceSlug],
            coverageRadiusKm: isCompany ? 40 : 25,
          },
          token,
        );
      } catch (profErr) {
        console.warn('Pro profile update notice:', profErr);
      }

      // If document was uploaded, submit KYC
      if (documentUrl) {
        try {
          await submitKyc(
            {
              ninNumber: compTaxId || `NIN-${Date.now().toString().slice(-8)}`,
              idCardFrontUrl: documentUrl,
              idCardBackUrl: documentUrl,
              artisanCardUrl: isCompany ? documentUrl : undefined,
            },
            token,
          );
        } catch (kycErr) {
          console.warn('KYC submission notice:', kycErr);
        }
      }

      // Store updated PRO role and profile session
      const storedUser = JSON.parse(localStorage.getItem('eqdili_user') || '{}');
      const updatedUser = {
        ...storedUser,
        role: 'PRO',
        fullName: storedUser.fullName || fullName,
        phoneNumber: phone || storedUser.phoneNumber,
        proProfile: updatedProProfileData || storedUser.proProfile,
      };
      setAuthSession(token, updatedUser);

      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || (lang === 'ar' ? 'حدث خطأ أثناء التسجيل' : lang === 'fr' ? 'Erreur lors de l\'inscription' : 'Registration error'));
    } finally {
      setLoading(false);
    }
  };

  const getServiceIcon = (slug: string) => {
    if (slug.includes('plomb') || slug.includes('chauffage')) return <Flame className="w-5 h-5 text-orange-500" />;
    if (slug.includes('clim') || slug.includes('froid')) return <Zap className="w-5 h-5 text-cyan-500" />;
    if (slug.includes('electr')) return <Zap className="w-5 h-5 text-amber-500" />;
    if (slug.includes('electromenager') || slug.includes('machine')) return <Refrigerator className="w-5 h-5 text-indigo-500" />;
    return <Wrench className="w-5 h-5 text-secondary" />;
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col justify-center items-center px-4 py-8 bg-background">
      <div className="w-full max-w-[760px] mx-auto">
        {/* Header Title */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary-container/50 text-brand-emerald mb-3">
            <Award className="w-4 h-4 text-brand-emerald" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {lang === 'ar' ? 'انضمام الحرفيين والشركات' : lang === 'fr' ? 'Onboarding Professionnels' : 'Professional Onboarding'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
            {lang === 'ar' ? 'أنشئ حسابك المهني في دقائق' : lang === 'fr' ? 'Créez votre compte Pro en quelques étapes' : 'Create your Pro Account in Minutes'}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1.5">
            {lang === 'ar'
              ? 'استقبل طلبات حقيقية من زبائن ولايتك مباشرة وبدون عمولة على الكاش'
              : lang === 'fr'
              ? 'Recevez des demandes de chantiers qualifiés dans votre zone géographique'
              : 'Receive real job requests directly in your area with zero commission on cash'}
          </p>
        </div>

        {/* Role Switcher Tabs (Client vs Pro) */}
        <div className="grid grid-cols-2 gap-2 p-1.5 mb-6 rounded-2xl bg-surface-container-low border border-border-subtle max-w-[540px] mx-auto">
          <Link
            href={`/${lang}/auth/register`}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-text-secondary hover:text-primary hover:bg-surface-canvas/60 font-semibold text-xs sm:text-sm transition-all"
          >
            <User className="w-4 h-4 text-brand-emerald shrink-0" />
            <span className="truncate">
              {lang === 'ar' ? 'حساب زبون (أفراد)' : lang === 'fr' ? 'Compte Client' : 'Customer Account'}
            </span>
          </Link>
          <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-surface-canvas shadow-xs border border-border-subtle/80 text-primary font-bold text-xs sm:text-sm">
            <Wrench className="w-4 h-4 text-secondary shrink-0" />
            <span className="truncate">
              {lang === 'ar' ? 'حساب مهني (حرفي / شركة)' : lang === 'fr' ? 'Compte Pro (Artisan / Société)' : 'Pro (Artisan / Company)'}
            </span>
          </div>
        </div>

        {/* ================= STEPPER PROGRESS BAR AT TOP ================= */}
        <div className="bg-surface-canvas rounded-2xl border border-border-subtle shadow-sm p-4 sm:p-6 mb-6">
          {/* Visual Percentage Progress Bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs font-bold text-text-secondary mb-2">
              <span>
                {lang === 'ar' ? `المرحلة ${currentStep} من 4` : lang === 'fr' ? `Étape ${currentStep} sur 4` : `Step ${currentStep} of 4`}
              </span>
              <span className="text-brand-emerald font-mono">
                {currentStep === 1 ? '25%' : currentStep === 2 ? '50%' : currentStep === 3 ? '75%' : '100%'}
              </span>
            </div>
            <div className="w-full bg-surface-container-low h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-brand-emerald h-full transition-all duration-300 ease-out rounded-full"
                style={{ width: `${(currentStep / 4) * 100}%` }}
              />
            </div>
          </div>

          {/* Stepper Steps Row */}
          <div className="grid grid-cols-4 gap-2">
            {steps.map((s) => {
              const isPassed = currentStep > s.number;
              const isCurrent = currentStep === s.number;
              return (
                <div key={s.number} className="flex flex-col items-center text-center">
                  <div
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isPassed
                        ? 'bg-brand-emerald text-white shadow-xs'
                        : isCurrent
                        ? 'bg-primary-container text-white ring-4 ring-primary-container/20 shadow-xs'
                        : 'bg-surface-container text-text-tertiary'
                    }`}
                  >
                    {isPassed ? <Check className="w-4 h-4" /> : s.number}
                  </div>
                  <span
                    className={`text-[11px] font-semibold mt-1.5 line-clamp-1 ${
                      isCurrent
                        ? 'text-primary font-bold'
                        : isPassed
                        ? 'text-brand-emerald'
                        : 'text-text-tertiary'
                    }`}
                  >
                    {s.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>


        {/* Primary Form Container */}
        <div className="bg-surface-canvas rounded-2xl border border-border-subtle shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] p-6 sm:p-8">
          {/* Error Banner */}
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* ================= STEP 1: ACCOUNT TYPE & IDENTITY ================= */}
            {currentStep === 1 && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h2 className="text-base font-bold text-primary mb-1">
                    {lang === 'ar' ? '1. اختر نوع الحساب والبيانات' : lang === 'fr' ? '1. Choisissez la structure de votre compte' : '1. Choose Account Structure'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'حدد ما إذا كنت تعمل كحرفي مستقل بمفردك أو كشركة ومقاولة ذات سجل تجاري'
                      : lang === 'fr'
                      ? 'Indiquez si vous exercez à titre individuel ou en tant qu\'entreprise / société'
                      : 'Specify whether you operate as an independent artisan or as a registered company'}
                  </p>
                </div>

                {/* Account Type Selector Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAccountType('individual')}
                    className={`flex items-center gap-3.5 p-4 rounded-xl border text-start transition-all cursor-pointer ${
                      accountType === 'individual'
                        ? 'bg-secondary-container/20 border-brand-emerald text-primary ring-2 ring-brand-emerald/20'
                        : 'border-border-subtle bg-surface-subtle hover:bg-surface-container text-text-secondary'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                        accountType === 'individual'
                          ? 'bg-primary-container text-white'
                          : 'bg-surface-canvas text-text-secondary'
                      }`}
                    >
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-sm font-bold block">
                        {lang === 'ar' ? 'حرفي مستقل (Solo Pro)' : lang === 'fr' ? 'Artisan Indépendant' : 'Independent Pro'}
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        {lang === 'ar' ? 'سباك، كهربائي، فني صيانة مستقل...' : lang === 'fr' ? 'Artisan individuel ou auto-entrepreneur' : 'Individual artisan or freelance technician'}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAccountType('company');
                      setIsGoogleAuthed(false); // Crucial: Reset Google auth if switching to company!
                    }}
                    className={`flex items-center gap-3.5 p-4 rounded-xl border text-start transition-all cursor-pointer ${
                      accountType === 'company'
                        ? 'bg-secondary-container/20 border-brand-emerald text-primary ring-2 ring-brand-emerald/20'
                        : 'border-border-subtle bg-surface-subtle hover:bg-surface-container text-text-secondary'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                        accountType === 'company'
                          ? 'bg-primary-container text-white'
                          : 'bg-surface-canvas text-text-secondary'
                      }`}
                    >
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-sm font-bold block">
                        {lang === 'ar' ? 'شركة / مقاولة صيانة' : lang === 'fr' ? 'Entreprise / Société' : 'Company / Contractor'}
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        {lang === 'ar' ? 'شركة بسجل تجاري وفريق فنيين...' : lang === 'fr' ? 'Entité commerciale avec équipe technique' : 'Registered business with technician team'}
                      </span>
                    </div>
                  </button>
                </div>

                {/* Google Sign Up: ONLY for Individual Artisans */}
                {accountType === 'individual' ? (
                  <div className="p-4 rounded-xl bg-surface-subtle border border-border-subtle text-center">
                    <p className="text-xs font-bold text-text-primary mb-2.5">
                      {lang === 'ar'
                        ? 'التسجيل السريع كحرفي مستقل بحساب Google:'
                        : lang === 'fr'
                        ? 'Inscription rapide en 1-clic avec Google (Artisan Solo) :'
                        : 'Quick 1-click registration with Google (Solo Pro):'}
                    </p>
                    <GoogleAuthButton
                      lang={lang}
                      mode="signup"
                      role="PRO"
                      preventRedirect={true}
                      onSuccess={(user) => {
                        if (user?.fullName) {
                          setIndName(user.fullName);
                        }
                        if (user?.email) {
                          setIndEmail(user.email);
                        }
                        setIsGoogleAuthed(true);
                        setCurrentStep(2);
                      }}
                      onError={(err) => setError(err)}
                      onLoadingChange={(isLoading) => setLoading(isLoading)}
                    />
                    <div className="relative my-4 text-center">
                      <hr className="border-border-subtle" />
                      <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-surface-subtle px-3 text-[11px] text-text-tertiary">
                        {lang === 'ar' ? 'أو التسجيل اليدوي بالبريد وكلمة المرور' : lang === 'fr' ? 'ou par e-mail et mot de passe' : 'or via email and password'}
                      </span>
                    </div>
                  </div>
                ) : (
                  /* Notice for Companies: Strictly no Google auth allowed */
                  <div className="p-3.5 rounded-xl bg-surface-tint-teal/40 border border-secondary/20 flex items-start gap-3 text-xs">
                    <Building2 className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-primary">
                        {lang === 'ar' ? 'تسجيل رسمي للشركات والمقاولات' : lang === 'fr' ? 'Inscription officielle Entreprise & Société' : 'Official Business Registration'}
                      </p>
                      <p className="text-text-secondary mt-0.5">
                        {lang === 'ar'
                          ? 'تُسجل الشركات باستخدام البريد الإلكتروني الرسمي وبيانات السجل التجاري لضمان الفوترة والتحقق القانوني.'
                          : lang === 'fr'
                          ? 'Les comptes entreprises doivent être enregistrés avec une adresse e-mail professionnelle pour la liaison du Registre de Commerce.'
                          : 'Company accounts must register with an official business email address for commercial verification.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-border-subtle space-y-4">
                  {/* Company specific fields */}
                  {accountType === 'company' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-text-primary mb-1.5">
                          {lang === 'ar' ? 'اسم الشركة / المؤسسة *' : lang === 'fr' ? 'Raison sociale de l\'entreprise *' : 'Company Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={compName}
                          onChange={(e) => setCompName(e.target.value)}
                          placeholder="ex: Biskra Climatisation SARL"
                          className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-text-primary mb-1.5">
                          {lang === 'ar' ? 'اسم ممثل الشركة *' : lang === 'fr' ? 'Nom du représentant légal *' : 'Legal Representative Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={compRepName}
                          onChange={(e) => setCompRepName(e.target.value)}
                          placeholder="ex: Mohamed Cherif"
                          className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                        />
                      </div>
                    </div>
                  ) : (
                    /* Individual Pro fields */
                    <div>
                      <label className="block text-xs font-semibold text-text-primary mb-1.5">
                        {lang === 'ar' ? 'الاسم واللقب *' : lang === 'fr' ? 'Nom et Prénom complet *' : 'Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={indName}
                        onChange={(e) => setIndName(e.target.value)}
                        placeholder="ex: Khaled Biskri"
                        className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                      />
                    </div>
                  )}

                  {/* Email field */}
                  <div>
                    <label className="block text-xs font-semibold text-text-primary mb-1.5">
                      {lang === 'ar' ? 'البريد الإلكتروني *' : lang === 'fr' ? 'Adresse e-mail *' : 'Email Address *'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        required
                        value={accountType === 'company' ? compEmail : indEmail}
                        onChange={(e) => {
                          if (accountType === 'company') setCompEmail(e.target.value);
                          else setIndEmail(e.target.value);
                        }}
                        placeholder="contact@pro.dz"
                        className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                      />
                    </div>
                  </div>

                  {/* Password fields (hidden if authed via Google) */}
                  {!isGoogleAuthed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-text-primary mb-1.5">
                          {t.passwordLabel} *
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-4 pr-10 rtl:pr-4 rtl:pl-10 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3.5 rtl:left-3.5 rtl:right-auto top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-text-primary mb-1.5">
                          {lang === 'ar' ? 'تأكيد كلمة المرور *' : lang === 'fr' ? 'Confirmer le mot de passe *' : 'Confirm Password *'}
                        </label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= STEP 2: PHONE & TRADE ================= */}
            {currentStep === 2 && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h2 className="text-base font-bold text-primary mb-1">
                    {lang === 'ar' ? '2. رقم الهاتف والتخصص المهني' : lang === 'fr' ? '2. Téléphone mobile et Métier' : '2. Mobile Phone and Trade'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'رقم الهاتف ضروري لتلقي إشعارات الطلبات والتواصل مع الزبائن بعد قبول العرض'
                      : lang === 'fr'
                      ? 'Renseignez votre numéro de mobile pro et sélectionnez votre spécialité d\'intervention'
                      : 'Your phone number is required to receive job alerts and contact customers once a quote is accepted'}
                  </p>
                </div>

                {/* Primary Phone Number Field */}
                <div className="p-4 rounded-xl bg-surface-subtle border border-border-subtle space-y-2">
                  <label className="block text-xs font-bold text-text-primary flex items-center gap-2">
                    <Phone className="w-4 h-4 text-brand-emerald" />
                    <span>{lang === 'ar' ? 'رقم الهاتف المحمول المهني *' : lang === 'fr' ? 'Numéro de mobile professionnel *' : 'Professional Mobile Phone *'}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="bg-surface-canvas border border-border-subtle px-3.5 py-3 rounded-xl text-xs font-bold text-text-secondary shrink-0">
                      🇩🇿 +213
                    </span>
                    <input
                      type="tel"
                      required
                      value={accountType === 'company' ? compPhone : indPhone}
                      onChange={(e) => {
                        if (accountType === 'company') setCompPhone(e.target.value);
                        else setIndPhone(e.target.value);
                      }}
                      placeholder="0661 23 45 67"
                      className="w-full bg-surface-canvas focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary font-semibold outline-none border border-border-subtle focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                    />
                  </div>
                  <p className="text-[11px] text-text-tertiary">
                    {lang === 'ar'
                      ? '🔒 رقمك محمي وسري ولا يظهر للزبون إلا بعد اختياره لعرض سعرك وتأكيد الطلب.'
                      : lang === 'fr'
                      ? '🔒 Votre numéro est masqué et révélé au client uniquement après acceptation de votre devis.'
                      : '🔒 Your phone number is hidden and only revealed to the client after they accept your quote.'}
                  </p>
                </div>

                {/* Service Cards Grid */}
                <div>
                  <label className="block text-xs font-bold text-text-primary mb-2.5">
                    {lang === 'ar' ? 'المهنة الأساسية *' : lang === 'fr' ? 'Spécialité principale *' : 'Primary Trade *'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {servicesList.map((service) => {
                      const isSelected = selectedServiceSlug === service.slug;
                      return (
                        <button
                          key={service.id || service.slug}
                          type="button"
                          onClick={() => setSelectedServiceSlug(service.slug)}
                          className={`flex items-center gap-3.5 p-4 rounded-xl border text-start transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-secondary-container/20 border-brand-emerald text-primary ring-2 ring-brand-emerald/20 shadow-xs'
                              : 'border-border-subtle bg-surface-subtle hover:bg-surface-container text-text-secondary'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-primary-container text-white' : 'bg-surface-canvas'
                            }`}
                          >
                            {getServiceIcon(service.slug)}
                          </div>
                          <div className="flex-1">
                            <span className="text-sm font-bold block text-text-primary">
                              {formatServiceName(service, lang)}
                            </span>
                            <span className="text-[11px] text-text-secondary line-clamp-1">
                              {lang === 'ar' ? (service.category?.nameAr || service.category?.nameFr || service.slug) : (service.category?.nameFr || service.slug)}
                            </span>
                          </div>
                          {isSelected && (
                            <div className="w-5 h-5 rounded-full bg-brand-emerald text-white flex items-center justify-center shrink-0">
                              <Check className="w-3.5 h-3.5" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Company additional fields on Step 2 */}
                {accountType === 'company' && (
                  <div className="pt-4 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-text-primary mb-1.5">
                        {lang === 'ar' ? 'حجم فريق العمل الفني' : lang === 'fr' ? 'Taille de l\'équipe technique' : 'Technical Team Size'}
                      </label>
                      <select
                        value={compTeamSize}
                        onChange={(e) => setCompTeamSize(e.target.value)}
                        className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container"
                      >
                        <option value="1-5">1 - 5 {lang === 'ar' ? 'فنيين' : lang === 'fr' ? 'techniciens' : 'technicians'}</option>
                        <option value="6-15">6 - 15 {lang === 'ar' ? 'فنيين' : lang === 'fr' ? 'techniciens' : 'technicians'}</option>
                        <option value="16+">+16 {lang === 'ar' ? 'فنيين' : lang === 'fr' ? 'techniciens' : 'technicians'}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-text-primary mb-1.5">
                        {lang === 'ar' ? 'رقم السجل التجاري / NIF' : lang === 'fr' ? 'N° Registre de Commerce (RC / NIF)' : 'Trade Register No. (RC / NIF)'}
                      </label>
                      <input
                        type="text"
                        value={compTaxId}
                        onChange={(e) => setCompTaxId(e.target.value)}
                        placeholder="07/00-1234567A"
                        className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= STEP 3: GEOGRAPHIC ZONE ================= */}
            {currentStep === 3 && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h2 className="text-base font-bold text-primary mb-1">
                    {lang === 'ar' ? '3. المنطقة الجغرافية ونطاق العمل' : lang === 'fr' ? '3. Zone d\'intervention géographique' : '3. Geographic Service Area'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'حدد الولاية والبلدية التي تنطلق منها، ونطاق الكيلومترات التي تستطيع التنقل إليها'
                      : lang === 'fr'
                      ? 'Précisez votre wilaya et commune de base ainsi que votre rayon de mobilité'
                      : 'Specify your base wilaya and commune as well as your operational travel radius'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-text-primary mb-1.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-secondary" />
                      <span>{lang === 'ar' ? 'الولاية الأساسية *' : lang === 'fr' ? 'Wilaya de base *' : 'Base Wilaya *'}</span>
                    </label>
                    <select
                      value={selectedWilaya}
                      onChange={(e) => setSelectedWilaya(Number(e.target.value))}
                      className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container"
                    >
                      {wilayas.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} - {formatWilayaName(w, lang)} {w.isActive ? '⭐' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-primary mb-1.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-secondary" />
                      <span>{lang === 'ar' ? 'البلدية الأساسية *' : lang === 'fr' ? 'Commune de base *' : 'Base Commune *'}</span>
                    </label>
                    <select
                      value={selectedCommune}
                      onChange={(e) => setSelectedCommune(Number(e.target.value))}
                      className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-sm text-text-primary outline-none border border-transparent focus:border-primary-container"
                    >
                      {communes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {formatCommuneName(c, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Radius Highlight Box */}
                <div className="p-4 rounded-xl bg-surface-tint-teal/50 border border-secondary/20 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-secondary-container text-brand-emerald flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <p className="font-bold text-primary">
                      {lang === 'ar'
                        ? `نطاق التغطية التلقائي: ${accountType === 'company' ? '40' : '25'} كلم`
                        : lang === 'fr'
                        ? `Rayon d'intervention automatique : ${accountType === 'company' ? '40' : '25'} km`
                        : `Default service radius: ${accountType === 'company' ? '40' : '25'} km`}
                    </p>
                    <p className="text-text-secondary mt-0.5">
                      {lang === 'ar'
                        ? 'ستتلقى إشعارات فورية لجميع الطلبات في بلديتك والبلديات المجاورة الواقعة ضمن هذا النطاق.'
                        : lang === 'fr'
                        ? 'Vous recevrez en temps réel les chantiers postés dans votre commune et les localités environnantes.'
                        : 'You will receive real-time notifications for jobs posted in your commune and surrounding localities.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ================= STEP 4: VERIFICATION & FINAL SUBMIT ================= */}
            {currentStep === 4 && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div>
                  <h2 className="text-base font-bold text-primary mb-1">
                    {lang === 'ar' ? '4. توثيق الحساب ومراجعة البيانات' : lang === 'fr' ? '4. Vérification d\'identité & Finalisation' : '4. Identity Verification & Review'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'حمّل وثيقة إثبات الهوية للحصول على شارة التوثيق والبدء في استلام الطلبات'
                      : lang === 'fr'
                      ? 'Téléversez un justificatif pour obtenir le badge Pro vérifié et débloquer les devis'
                      : 'Upload verification documents to earn the Verified Pro badge and start quoting'}
                  </p>
                </div>

                {/* Document Upload Zone */}
                <div className="relative group border-2 border-dashed border-border-strong hover:border-brand-emerald rounded-2xl p-6 text-center bg-surface-subtle hover:bg-surface-container-low transition-colors flex flex-col items-center justify-center cursor-pointer">
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={(e) => handleFileUpload(e, accountType)}
                    disabled={uploadingDoc}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <div className="w-12 h-12 rounded-full bg-surface-canvas flex items-center justify-center text-primary-container shadow-xs mb-2 group-hover:scale-105 transition-transform">
                    {uploadingDoc ? (
                      <div className="w-5 h-5 border-2 border-brand-emerald border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <UploadCloud className="w-6 h-6 text-primary-container" />
                    )}
                  </div>
                  <p className="text-sm font-bold text-primary mb-0.5">
                    {accountType === 'company'
                      ? (lang === 'ar' ? 'حمّل السجل التجاري (RC / Registre de Commerce)' : lang === 'fr' ? 'Téléversez le Registre de Commerce (RC)' : 'Upload Commercial Register (RC)')
                      : (lang === 'ar' ? 'حمّل بطاقة التعريف الوطنية أو بطاقة الحرفي' : lang === 'fr' ? 'Téléversez votre CNI ou Carte d\'artisan' : 'Upload National ID card or Artisan Card')}
                  </p>
                  <p className="text-xs text-text-secondary mb-2">
                    {lang === 'ar'
                      ? 'اضغط هنا أو اسحب الملف (JPG, PNG, PDF حتى 10 ميغابايت)'
                      : lang === 'fr'
                      ? 'Glissez-déposez ou parcourez vos fichiers (JPG, PNG, PDF jusqu\'à 10 Mo)'
                      : 'Click or drag files here (JPG, PNG, PDF up to 10 MB)'}
                  </p>

                  {(indIdFileName || compRcFileName) && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-canvas text-brand-emerald shadow-xs text-xs font-semibold">
                      <CheckCircle className="w-4 h-4 text-brand-emerald" />
                      <span className="truncate max-w-[200px]">{indIdFileName || compRcFileName}</span>
                    </div>
                  )}
                </div>

                {/* Recap Summary Box */}
                <div className="p-4 rounded-xl bg-surface-subtle border border-border-subtle space-y-2 text-xs">
                  <span className="font-bold text-text-primary block mb-2 uppercase tracking-wider text-[11px]">
                    {lang === 'ar' ? 'ملخص الحساب قبل التأكيد' : lang === 'fr' ? 'Récapitulatif de votre inscription' : 'Registration Summary'}
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-text-secondary">
                    <div>
                      <span className="text-text-tertiary block">{lang === 'ar' ? 'الاسم:' : lang === 'fr' ? 'Nom :' : 'Name:'}</span>
                      <span className="font-semibold text-text-primary">
                        {accountType === 'company' ? compName : indName}
                      </span>
                    </div>
                    <div>
                      <span className="text-text-tertiary block">{lang === 'ar' ? 'الهاتف:' : lang === 'fr' ? 'Téléphone :' : 'Phone:'}</span>
                      <span className="font-semibold text-text-primary font-mono">
                        {accountType === 'company' ? compPhone : indPhone}
                      </span>
                    </div>
                    <div>
                      <span className="text-text-tertiary block">{lang === 'ar' ? 'المهنة:' : lang === 'fr' ? 'Métier :' : 'Trade:'}</span>
                      <span className="font-semibold text-text-primary">
                        {formatServiceName(servicesList.find((s) => s.slug === selectedServiceSlug) || { slug: selectedServiceSlug, nameFr: selectedServiceSlug }, lang)}
                      </span>
                    </div>
                    <div>
                      <span className="text-text-tertiary block">{lang === 'ar' ? 'المنطقة:' : lang === 'fr' ? 'Zone :' : 'Area:'}</span>
                      <span className="font-semibold text-text-primary">
                        {formatCommuneName(communes.find((c) => c.id === selectedCommune) || { nameFr: String(selectedCommune) }, lang)}, {lang === 'ar' ? 'ولاية' : lang === 'fr' ? 'Wilaya' : 'Wilaya'} {selectedWilaya}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-brand-emerald font-bold">
                    <span>{lang === 'ar' ? 'هدية الترحيب الفورية:' : lang === 'fr' ? 'Crédits de bienvenue offerts :' : 'Instant Welcome Gift:'}</span>
                    <span>100 {lang === 'ar' ? 'نقطة رصيد مجانية' : lang === 'fr' ? 'crédits gratuits' : 'free credits'}</span>
                  </div>
                </div>

                {/* Agreement Checkbox */}
                <label className="flex items-start gap-3 p-3 rounded-xl border border-border-subtle bg-surface-canvas cursor-pointer hover:bg-surface-subtle transition-colors">
                  <input
                    type="checkbox"
                    checked={accountType === 'company' ? compAgree : indAgree}
                    onChange={(e) => {
                      if (accountType === 'company') setCompAgree(e.target.checked);
                      else setIndAgree(e.target.checked);
                    }}
                    className="mt-0.5 w-4 h-4 rounded text-primary-container focus:ring-0 accent-primary-container"
                  />
                  <span className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'أوافق على شروط الاستخدام، سياسة الخصوصية، وميثاق الجودة والمصداقية لمنصة اقضيلي.'
                      : lang === 'fr'
                      ? 'J\'accepte les conditions d\'utilisation, la politique de confidentialité et la charte de qualité d\'Eqdili.'
                      : 'I agree to the Terms of Service, Privacy Policy, and Eqdili Quality Charter.'}
                  </span>
                </label>
              </div>
            )}

            {/* ================= STEPPER NAVIGATION BUTTONS ================= */}
            <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-border-subtle">
              {currentStep > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="px-5 py-3 rounded-xl border border-border-strong text-text-primary hover:bg-surface-subtle text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t.back}</span>
                </button>
              ) : (
                <div />
              )}

              {currentStep < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-6 py-3 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-xs sm:text-sm font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
                >
                  <span>{t.next}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  className="px-7 py-3.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-xs sm:text-sm font-bold transition-all shadow-md hover:shadow-lg flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {loading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span>{lang === 'ar' ? 'إتمام التسجيل والبدء' : lang === 'fr' ? 'Finaliser mon inscription Pro' : 'Complete Pro Registration'}</span>
                      <CheckCircle className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Footer Login Link */}
        <div className="text-center mt-6 text-xs text-text-secondary">
          <span>{lang === 'ar' ? 'لديك حساب حرفي بالفعل؟' : lang === 'fr' ? 'Vous avez déjà un compte Pro ?' : 'Already have a Pro account?'} </span>
          <Link href={`/${lang}/auth/login?role=pro`} className="font-bold text-brand-emerald hover:underline">
            {t.login}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ProRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProRegisterContent />
    </Suspense>
  );
}
