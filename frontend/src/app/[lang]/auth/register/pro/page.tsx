'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatWilayaName,
  formatCommuneName,
  formatServiceName,
} from '@/lib/translations';
import {
  registerProAtomic,
  uploadFile,
  updateProProfile,
  submitKyc,
  fetchWilayas,
  fetchCommunes,
  fetchServices,
  setAuthSession,
  resolveSafeRoleRedirect,
} from '@/lib/api';
import {
  AuthUser,
  CommuneSummary,
  ProProfileSummary,
  ServiceSummary,
  WilayaSummary,
  getErrorMessage,
} from '@/lib/types';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import RoleGuard from '@/components/RoleGuard';

function normalizeAlgerianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('213') && digits.length >= 12) return `+${digits.slice(0, 12)}`;
  if (digits.startsWith('0') && digits.length === 10) return `+213${digits.slice(1)}`;
  if (digits.length === 9) return `+213${digits}`;
  return raw.startsWith('+') ? raw : `+213${digits}`;
}

function ProRegisterContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const redirectUrl = resolveSafeRoleRedirect(lang, 'PRO', searchParams.get('redirect'));

  const [isGoogleAuthed, setIsGoogleAuthed] = useState(false);
  const [accountType, setAccountType] = useState<'individual' | 'company'>('individual');

  // Dynamic geographic & service data from DB
  const [wilayas, setWilayas] = useState<WilayaSummary[]>([]);
  const [communes, setCommunes] = useState<CommuneSummary[]>([]);
  const [servicesList, setServicesList] = useState<ServiceSummary[]>([]);

  const [selectedWilaya, setSelectedWilaya] = useState<number | ''>('');
  const [selectedCommune, setSelectedCommune] = useState<number | ''>('');
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Individual fields
  const [indName, setIndName] = useState('');
  const [indEmail, setIndEmail] = useState('');
  const [indPhone, setIndPhone] = useState('');
  const [indAgree, setIndAgree] = useState(false);

  // Company fields
  const [compName, setCompName] = useState('');
  const [compEmail, setCompEmail] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compRepName, setCompRepName] = useState('');
  const [compTaxId, setCompTaxId] = useState('');
  const [compAgree, setCompAgree] = useState(false);

  // KYC fields (shared, deferred upload until authenticated)
  const [ninNumber, setNinNumber] = useState('');
  const [cniFrontFile, setCniFrontFile] = useState<File | null>(null);
  const [cniBackFile, setCniBackFile] = useState<File | null>(null);
  const [artisanCardFile, setArtisanCardFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    const savedUserStr = localStorage.getItem('eqdili_user');
    if (!savedToken || !savedUserStr) return;

    let cancelled = false;
    try {
      const savedUser = JSON.parse(savedUserStr) as AuthUser;
      if (savedUser.role === 'ADMIN') {
        router.replace(`/${lang}/admin?notice=unauthorized`);
        return;
      }
      if (savedUser.role === 'PRO' && savedUser.proProfile?.communeId) {
        router.push(`/${lang}/pro`);
        return;
      }
      queueMicrotask(() => {
        if (cancelled) return;
        if (savedUser.fullName) {
          setIndName(savedUser.fullName);
          setCompRepName(savedUser.fullName);
        }
        if (savedUser.email) {
          setIndEmail(savedUser.email);
          setCompEmail(savedUser.email);
        }
        if (savedUser.phoneNumber) {
          const clean = savedUser.phoneNumber.replace(/^\+213/, '');
          setIndPhone(clean);
          setCompPhone(clean);
        }
        setIsGoogleAuthed(true);
      });
    } catch {
      // ignore
    }
    return () => {
      cancelled = true;
    };
  }, [lang, router]);

  useEffect(() => {
    let loadedWilayas: WilayaSummary[] = [];
    let activeWilayaObj: WilayaSummary | null = null;
    Promise.all([fetchWilayas(true), fetchServices()])
      .then(([wList, sList]: [WilayaSummary[], ServiceSummary[]]) => {
        if (Array.isArray(wList) && wList.length > 0) {
          loadedWilayas = wList.filter((w) => w.isActive !== false);
          setWilayas(loadedWilayas);
          activeWilayaObj = loadedWilayas[0] || null;
        }
        const initCode = activeWilayaObj?.code ?? '';
        setSelectedWilaya(initCode);
        if (Array.isArray(sList) && sList.length > 0) {
          setServicesList(sList);
          setSelectedServiceSlug(sList[0].slug || '');
        }
        return initCode ? fetchCommunes(Number(initCode)) : [];
      })
      .then((cList: CommuneSummary[]) => {
        const activeCommunes = Array.isArray(cList)
          ? cList.filter((commune) => commune.isActive !== false)
          : [];
        if (activeCommunes.length > 0) {
          setCommunes(activeCommunes);
          const capital = activeWilayaObj
            ? activeCommunes.find(
                (c) =>
                  c.nameFr?.toLowerCase() === activeWilayaObj?.nameFr?.toLowerCase() ||
                  c.nameAr === activeWilayaObj?.nameAr
              )
            : undefined;
          setSelectedCommune((capital || activeCommunes[0]).id);
        } else {
          setCommunes([]);
          setSelectedCommune('');
        }
      })
      .catch(() => {
        setError(
          lang === 'ar'
            ? 'تعذر تحميل الولايات والخدمات المتاحة. يرجى المحاولة مرة أخرى.'
            : lang === 'fr'
            ? 'Impossible de charger les wilayas et services disponibles. Réessayez.'
            : 'Could not load available wilayas and services. Please try again.'
        );
      });
  }, [lang]);

  const handleWilayaChange = async (code: number | '') => {
    setSelectedWilaya(code);
    if (!code) {
      setCommunes([]);
      setSelectedCommune('');
      return;
    }
    try {
      const cList = (await fetchCommunes(code)) as CommuneSummary[];
      const activeCommunes = Array.isArray(cList)
        ? cList.filter((commune) => commune.isActive !== false)
        : [];
      if (activeCommunes.length > 0) {
        setCommunes(activeCommunes);
        const wObj = wilayas.find((w) => Number(w.code) === Number(code));
        const capital = wObj
          ? activeCommunes.find(
              (c) =>
                c.nameFr?.toLowerCase() === wObj.nameFr?.toLowerCase() ||
                c.nameAr === wObj.nameAr
            )
          : null;
        setSelectedCommune((capital || activeCommunes[0]).id);
      } else {
        setCommunes([]);
        setSelectedCommune('');
      }
    } catch {
      setCommunes([]);
      setSelectedCommune('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const isCompany = accountType === 'company';
    const fullName = isCompany ? compRepName.trim() || compName.trim() : indName.trim();
    const email = isCompany ? compEmail.trim() : indEmail.trim();
    const phoneRaw = isCompany ? compPhone.trim() : indPhone.trim();
    const phone = normalizeAlgerianPhone(phoneRaw);
    const agree = isCompany ? compAgree : indAgree;
    const hasAnyKycInput = Boolean(ninNumber.trim() || cniFrontFile || cniBackFile || artisanCardFile);

    if (!selectedWilaya || !selectedCommune || !selectedServiceSlug) {
      setError(
        lang === 'ar'
          ? 'يرجى اختيار التخصص والولاية والبلدية المتاحة.'
          : lang === 'fr'
          ? 'Veuillez choisir une spécialité, une wilaya et une commune disponibles.'
          : 'Choose an available specialty, wilaya, and commune.'
      );
      return;
    }

    if (isCompany && !compName.trim()) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال اسم الشركة أو المؤسسة'
          : lang === 'fr'
          ? 'Veuillez saisir le nom de l’entreprise'
          : 'Please enter the business name'
      );
      return;
    }
    if (!fullName) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال الاسم الكامل'
          : lang === 'fr'
          ? 'Veuillez saisir votre nom complet'
          : 'Please enter your full name'
      );
      return;
    }
    if (!phoneRaw || phoneRaw.replace(/\D/g, '').length < 9) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال رقم هاتف جزائري صحيح'
          : lang === 'fr'
          ? 'Veuillez saisir un numéro de téléphone algérien valide'
          : 'Please enter a valid Algerian mobile number'
      );
      return;
    }
    if (!isGoogleAuthed) {
      if (password.length < 8) {
        setError(
          lang === 'ar'
            ? 'كلمة المرور يجب أن لا تقل عن 8 أحرف'
            : lang === 'fr'
            ? 'Le mot de passe doit contenir au moins 8 caractères'
            : 'Password must be at least 8 characters'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(
          lang === 'ar'
            ? 'كلمتا المرور غير متطابقتين'
            : lang === 'fr'
            ? 'Les mots de passe ne correspondent pas'
            : 'Passwords do not match'
        );
        return;
      }
    }
    if (hasAnyKycInput && (!ninNumber.trim() || !cniFrontFile || !cniBackFile)) {
      setError(
        lang === 'ar'
          ? 'لإرسال ملف التوثيق الآن، يرجى إدخال رقم التعريف الوطني (NIN) ورفع وجه وظهر بطاقة التعريف معاً'
          : lang === 'fr'
          ? 'Pour soumettre votre KYC maintenant, renseignez votre NIN et téléversez le recto et le verso de votre CNI'
          : 'To submit KYC now, please provide your NIN and upload both front and back of your biometric ID card'
      );
      return;
    }
    if (hasAnyKycInput && !/^\d{18}$/.test(ninNumber.trim())) {
      setError(
        lang === 'ar'
          ? 'رقم التعريف الوطني (NIN) يجب أن يتكون من 18 رقماً بالضبط'
          : lang === 'fr'
          ? 'Le numéro NIN doit contenir exactement 18 chiffres'
          : 'National ID Number (NIN) must be exactly 18 digits'
      );
      return;
    }
    if (!agree) {
      setError(
        lang === 'ar'
          ? 'يرجى الموافقة على شروط الاستخدام'
          : lang === 'fr'
          ? 'Veuillez accepter les conditions d’utilisation'
          : 'Please accept the Terms of Service'
      );
      return;
    }

    setLoading(true);
    try {
      let token = localStorage.getItem('eqdili_token');
      const serviceObj = servicesList.find((s) => s.slug === selectedServiceSlug);
      const businessName = isCompany ? compName.trim() : fullName;
      const computedBio = isCompany
        ? `${compName.trim()} — ${formatServiceName(serviceObj || { slug: selectedServiceSlug }, lang)}${
            compTaxId.trim() ? ` (${compTaxId.trim()})` : ''
          }`
        : formatServiceName(serviceObj || { slug: selectedServiceSlug }, lang);

      const wasGoogleAuthed = isGoogleAuthed || Boolean(localStorage.getItem('eqdili_token'));
      let verificationEmailSent: boolean | undefined;
      let updatedProfile: ProProfileSummary | null = null;

      if (!isGoogleAuthed && !token) {
        // Atomic single-transaction Pro registration (User + ProProfile + welcome bonus + services)
        const regRes = await registerProAtomic({
          fullName: fullName.trim(),
          email: email || undefined,
          phoneNumber: phone,
          password,
          languagePref: lang,
          businessName,
          bio: computedBio,
          wilayaCode: Number(selectedWilaya),
          communeId: Number(selectedCommune),
          serviceSlugs: [selectedServiceSlug],
          coverageRadiusKm: isCompany ? 40 : 25,
        });
        token = regRes.accessToken || regRes.token;
        verificationEmailSent = regRes.verificationEmailSent;
        if (!token) throw new Error('Account creation failed');
        updatedProfile = regRes.proProfile || regRes.user?.proProfile || null;
        await setAuthSession(token, { ...regRes.user, role: 'PRO', proProfile: updatedProfile });
        setIsGoogleAuthed(true);
      } else {
        if (!token) throw new Error('Session expired, please log in again');
        updatedProfile = await updateProProfile(
          {
            businessName,
            bio: computedBio,
            phoneNumber: phone,
            wilayaCode: Number(selectedWilaya),
            communeId: Number(selectedCommune),
            serviceSlugs: [selectedServiceSlug],
            coverageRadiusKm: isCompany ? 40 : 25,
          },
          token,
        );
      }

      if (cniFrontFile && cniBackFile && ninNumber.trim()) {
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
            ninNumber: ninNumber.trim(),
            idCardFrontUrl: frontRes.url,
            idCardBackUrl: backRes.url,
            artisanCardUrl,
          },
          token
        );
      }

      const storedUser = JSON.parse(localStorage.getItem('eqdili_user') || '{}');
      const nextToken = updatedProfile?.accessToken || token;
      await setAuthSession(nextToken, {
        ...storedUser,
        role: storedUser.role === 'ADMIN' ? 'ADMIN' : 'PRO',
        fullName: storedUser.fullName || fullName,
        phoneNumber: phone || storedUser.phoneNumber,
        proProfile: updatedProfile || storedUser.proProfile,
      });

      if (!wasGoogleAuthed && email) {
        const sentParam = verificationEmailSent === false ? '&sent=0' : '';
        router.push(`/${lang}/auth/verify-email?email=${encodeURIComponent(email)}${sentParam}`);
      } else {
        router.push(redirectUrl);
      }
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'حدث خطأ أثناء التسجيل'
            : lang === 'fr'
            ? 'Erreur lors de l’inscription'
            : 'Registration error',
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-10 bg-background">
      <div className="flex flex-col w-full items-center justify-center max-w-[720px] mx-auto">
        {/* Page Title & Trust Subtitle (Stitch 07) */}
        <div className="flex flex-col items-center text-center mb-8 px-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface-tint-teal text-secondary mb-4 border border-secondary-fixed">
            <span
              className="material-symbols-outlined text-[17px]"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              verified
            </span>
            <span className="text-xs font-semibold tracking-wide">
              {lang === 'ar' ? 'بوابة الحرفيين والمؤسسات' : lang === 'fr' ? 'Espace Artisans & Entreprises' : 'Artisans & Businesses Portal'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-primary mb-3">
            {lang === 'ar' ? 'انضم كحرفي أو مؤسسة' : lang === 'fr' ? 'Devenir Artisan ou Entreprise' : 'Join as an Artisan or Business'}
          </h1>
          <p className="text-sm sm:text-base text-text-secondary max-w-lg mx-auto leading-relaxed">
            {lang === 'ar'
              ? 'استقبل طلبات تصليح حقيقية في ولايتك بدون عمولة على الدفع نقداً'
              : lang === 'fr'
              ? 'Recevez de vraies demandes dans votre wilaya avec 0% de commission sur le cash'
              : 'Receive real repair requests in your wilaya with zero commission on cash jobs'}
          </p>

          {/* Calm Value Highlights */}
          <div className="flex flex-wrap items-center justify-center gap-5 mt-5">
            <div className="flex items-center gap-1.5 text-text-secondary text-xs sm:text-sm font-medium">
              <span className="material-symbols-outlined text-[18px] text-secondary">check_circle</span>
              <span>
                {lang === 'ar'
                  ? 'بدون اشتراك شهري'
                  : lang === 'fr'
                  ? 'Sans abonnement mensuel'
                  : 'No monthly subscription'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-text-secondary text-xs sm:text-sm font-medium">
              <span className="material-symbols-outlined text-[18px] text-secondary">payments</span>
              <span>
                {lang === 'ar'
                  ? 'دفع نقدي 100%'
                  : lang === 'fr'
                  ? 'Paiement cash 100%'
                  : '100% cash payments'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-text-secondary text-xs sm:text-sm font-medium">
              <span className="material-symbols-outlined text-[18px] text-secondary">location_on</span>
              <span>
                {lang === 'ar'
                  ? 'طلبات في ولايتك'
                  : lang === 'fr'
                  ? 'Demandes locales'
                  : 'Verified local leads'}
              </span>
            </div>
          </div>
        </div>

        {/* Primary Registration Card */}
        <div className="w-full bg-surface-canvas rounded-xl shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] border border-border-subtle p-5 sm:p-8 mb-8">
          {!isGoogleAuthed && (
            <div className="mb-6">
              <GoogleAuthButton
                lang={lang}
                role="PRO"
                preventRedirect={true}
                onSuccess={(user) => {
                  setIsGoogleAuthed(true);
                  if (user?.fullName) {
                    setIndName(user.fullName);
                    setCompRepName(user.fullName);
                  }
                  if (user?.email) {
                    setIndEmail(user.email);
                    setCompEmail(user.email);
                  }
                }}
                onError={(msg) => setError(msg)}
              />
              <div className="relative flex py-5 items-center">
                <div className="flex-grow border-t border-border-subtle" />
                <span className="shrink mx-4 text-xs font-medium text-text-tertiary">
                  {lang === 'ar'
                    ? 'أو عبر البريد الإلكتروني'
                    : lang === 'fr'
                    ? 'Ou par e-mail'
                    : 'Or with email'}
                </span>
                <div className="flex-grow border-t border-border-subtle" />
              </div>
            </div>
          )}

          {/* Account Type Segmented Toggle */}
          <div className="mb-7">
            <label className="block text-sm font-semibold text-primary mb-2.5">
              {lang === 'ar' ? 'اختر نوع الحساب' : lang === 'fr' ? 'Type de compte' : 'Account Type'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 p-1.5 bg-surface-container-low rounded-xl gap-2" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={accountType === 'individual'}
                onClick={() => setAccountType('individual')}
                className={`flex items-center gap-3 p-3 min-h-[56px] rounded-lg text-start transition-all cursor-pointer ${
                  accountType === 'individual'
                    ? 'bg-surface-canvas shadow-sm'
                    : 'hover:text-primary text-text-secondary'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    accountType === 'individual'
                      ? 'bg-primary-container text-on-primary'
                      : 'bg-surface-container text-text-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">person</span>
                </div>
                <div className="flex flex-col">
                  <span
                    className={`text-sm font-bold ${
                      accountType === 'individual' ? 'text-primary' : 'text-text-secondary'
                    }`}
                  >
                    {lang === 'ar' ? 'حرفي مستقل' : lang === 'fr' ? 'Artisan indépendant' : 'Independent Artisan'}
                  </span>
                  <span className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'عمل فردي / تقني مستقل'
                      : lang === 'fr'
                      ? 'Technicien individuel'
                      : 'Solo artisan / technician'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={accountType === 'company'}
                onClick={() => setAccountType('company')}
                className={`flex items-center gap-3 p-3 min-h-[56px] rounded-lg text-start transition-all cursor-pointer ${
                  accountType === 'company'
                    ? 'bg-surface-canvas shadow-sm'
                    : 'hover:text-primary text-text-secondary'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    accountType === 'company'
                      ? 'bg-primary-container text-on-primary'
                      : 'bg-surface-container text-text-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">domain</span>
                </div>
                <div className="flex flex-col">
                  <span
                    className={`text-sm font-bold ${
                      accountType === 'company' ? 'text-primary' : 'text-text-secondary'
                    }`}
                  >
                    {lang === 'ar' ? 'شركة / مؤسسة' : lang === 'fr' ? 'Entreprise / Société' : 'Company / Agency'}
                  </span>
                  <span className="text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'فريق عمل أو مؤسسة مسجلة'
                      : lang === 'fr'
                      ? 'Équipe ou société enregistrée'
                      : 'Team or registered business'}
                  </span>
                </div>
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {accountType === 'company' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {lang === 'ar'
                      ? 'اسم الشركة أو المؤسسة'
                      : lang === 'fr'
                      ? 'Nom de l’entreprise'
                      : 'Company Name'}{' '}
                    <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-tertiary">
                      <span className="material-symbols-outlined text-[20px]">
                        apartment
                      </span>
                    </span>
                    <input
                      type="text"
                      required
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: مؤسسة الأمل للصيانة' : 'SARL Maintenance'}
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg ps-10 pe-4 py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {lang === 'ar'
                      ? 'البريد الإلكتروني المهني'
                      : lang === 'fr'
                      ? 'E-mail professionnel'
                      : 'Business Email'}
                  </label>
                  <div className="relative" dir="ltr">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-tertiary">
                      <span className="material-symbols-outlined text-[20px]">
                        mail
                      </span>
                    </span>
                    <input
                      type="email"
                      value={compEmail}
                      onChange={(e) => setCompEmail(e.target.value)}
                      placeholder="contact@company.dz"
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg pl-10 pr-4 py-2.5 text-sm outline-none ltr-override"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {t.fullNameLabel} <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-tertiary">
                      <span className="material-symbols-outlined text-[20px]">
                        badge
                      </span>
                    </span>
                    <input
                      type="text"
                      required
                      value={indName}
                      onChange={(e) => setIndName(e.target.value)}
                      placeholder={lang === 'ar' ? 'مثال: كريم بن علي' : 'Karim Benali'}
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg ps-10 pe-4 py-2.5 text-sm outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {lang === 'ar'
                      ? 'البريد الإلكتروني'
                      : lang === 'fr'
                      ? 'Adresse e-mail'
                      : 'Email Address'}
                  </label>
                  <div className="relative" dir="ltr">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-tertiary">
                      <span className="material-symbols-outlined text-[20px]">
                        mail
                      </span>
                    </span>
                    <input
                      type="email"
                      value={indEmail}
                      onChange={(e) => setIndEmail(e.target.value)}
                      placeholder="karim.pro@example.com"
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg pl-10 pr-4 py-2.5 text-sm outline-none ltr-override"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Algerian Phone Number */}
            <div>
              <label className="block text-sm font-semibold text-primary mb-1.5">
                {t.phoneLabel} <span className="text-error">*</span>
              </label>
              <div className="flex items-center gap-2" dir="ltr">
                <div className="flex items-center justify-center bg-surface-subtle rounded-lg px-3.5 min-h-[46px] shrink-0 border border-border-subtle">
                  <span className="text-sm font-semibold text-primary">🇩🇿 +213</span>
                </div>
                <div className="relative w-full">
                  <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-text-tertiary text-[20px]">
                    call
                  </span>
                  <input
                    type="tel"
                    required
                    value={accountType === 'company' ? compPhone : indPhone}
                    onChange={(e) =>
                      accountType === 'company'
                        ? setCompPhone(e.target.value)
                        : setIndPhone(e.target.value)
                    }
                    placeholder="555 12 34 56"
                    className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg pl-10 pr-4 py-2.5 text-sm outline-none ltr-override"
                  />
                </div>
              </div>
            </div>

            {/* Trade & Geography */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-primary mb-1.5">
                  {lang === 'ar' ? 'التخصص الرئيسي' : lang === 'fr' ? 'Spécialité' : 'Primary Specialty'}{' '}
                  <span className="text-error">*</span>
                </label>
                <select
                  value={selectedServiceSlug}
                  onChange={(e) => setSelectedServiceSlug(e.target.value)}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    {lang === 'ar' ? 'اختر التخصص' : lang === 'fr' ? 'Choisir une spécialité' : 'Choose a specialty'}
                  </option>
                  {servicesList.map((s) => (
                    <option key={s.slug || s.id} value={s.slug || ''}>
                      {formatServiceName(s, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-primary mb-1.5">
                  {lang === 'ar' ? 'الولاية' : 'Wilaya'} <span className="text-error">*</span>
                </label>
                <select
                  value={selectedWilaya}
                  onChange={(e) => handleWilayaChange(e.target.value ? Number(e.target.value) : '')}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    {lang === 'ar' ? 'اختر الولاية' : lang === 'fr' ? 'Choisir une wilaya' : 'Choose a wilaya'}
                  </option>
                  {wilayas.map((w) => (
                    <option key={w.code} value={w.code}>
                      {formatWilayaName(w, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-primary mb-1.5">
                  {lang === 'ar' ? 'البلدية' : 'Commune'} <span className="text-error">*</span>
                </label>
                <select
                  value={selectedCommune}
                  onChange={(e) => setSelectedCommune(e.target.value ? Number(e.target.value) : '')}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    {lang === 'ar' ? 'اختر البلدية' : lang === 'fr' ? 'Choisir une commune' : 'Choose a commune'}
                  </option>
                  {communes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCommuneName(c, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Password (unless Google-authed) */}
            {!isGoogleAuthed && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {t.passwordLabel} <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        lang === 'ar'
                          ? '8 أحرف على الأقل'
                          : lang === 'fr'
                          ? 'Min. 8 caractères'
                          : 'Min. 8 characters'
                      }
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-4 pe-11 py-2.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-text-secondary p-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-primary mb-1.5">
                    {t.confirmPassword} <span className="text-error">*</span>
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'أعد كتابة كلمة المرور'
                        : lang === 'fr'
                        ? 'Confirmer le mot de passe'
                        : 'Confirm password'
                    }
                    className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-4 py-2.5 text-sm outline-none"
                  />
                </div>
              </div>
            )}

            {/* Biometric KYC & Verification Section (Optional during signup, separate Front & Back) */}
            <div className="pt-2">
              <div className="rounded-xl border border-amber-star/40 bg-amber-bg/40 p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-bg text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">verified_user</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-on-tertiary-fixed">
                      {lang === 'ar'
                        ? 'التحقق من الهوية البيومترية (KYC) — اختياري الآن'
                        : lang === 'fr'
                        ? 'Vérification d’identité (KYC) — optionnelle à l’inscription'
                        : 'Biometric ID Verification (KYC) — optional at signup'}
                    </h3>
                    <p className="text-xs text-on-tertiary-fixed-variant mt-0.5 leading-relaxed">
                      {lang === 'ar'
                        ? 'يمكنك رفع وثائقك الآن أو لاحقاً من لوحة الحرفي. لا يتم تفعيل استقبال الطلبات إلا بعد اعتماد الوثائق.'
                        : lang === 'fr'
                        ? 'Téléversez vos documents maintenant ou plus tard depuis votre espace Pro. La réception de demandes est activée après validation.'
                        : 'Upload your documents now or later from your Pro dashboard. Leads are unlocked after admin approval.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-primary">
                        {lang === 'ar'
                          ? 'رقم التعريف الوطني (NIN)'
                          : lang === 'fr'
                          ? 'Numéro NIN (18 chiffres)'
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
                      value={ninNumber}
                      onChange={(e) => setNinNumber(e.target.value.replace(/\D/g, '').slice(0, 18))}
                      placeholder={lang === 'ar' ? '18 رقماً' : lang === 'fr' ? '18 chiffres' : '18-digit NIN'}
                      className="w-full min-h-[42px] bg-surface-canvas border border-amber-star/30 rounded-lg px-3.5 text-xs outline-none ltr-override"
                    />
                  </div>
                  {accountType === 'company' && (
                    <div>
                      <label className="block text-xs font-semibold text-primary mb-1">
                        {lang === 'ar'
                          ? 'رقم السجل التجاري / NIF (اختياري)'
                          : lang === 'fr'
                          ? 'N° Registre Commerce (optionnel)'
                          : 'Trade Register / NIF (optional)'}
                      </label>
                      <input
                        type="text"
                        value={compTaxId}
                        onChange={(e) => setCompTaxId(e.target.value)}
                        placeholder={lang === 'ar' ? 'رقم السجل التجاري' : 'RC / NIF'}
                        className="w-full min-h-[42px] bg-surface-canvas border border-amber-star/30 rounded-lg px-3.5 text-xs outline-none ltr-override"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    htmlFor="kyc-front-file"
                    className="cursor-pointer bg-surface-canvas hover:bg-surface-warm border border-dashed border-amber-star/50 transition-colors rounded-lg p-4 text-center flex flex-col items-center justify-center gap-1.5"
                  >
                    <input
                      id="kyc-front-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={(e) => setCniFrontFile(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                    <span className="material-symbols-outlined text-[22px] text-primary-container">badge</span>
                    <span className="text-xs font-semibold text-primary">
                      {cniFrontFile
                        ? cniFrontFile.name
                        : lang === 'ar'
                        ? 'الوجه الأمامي للبطاقة (Recto)'
                        : lang === 'fr'
                        ? 'Recto CNI'
                        : 'Biometric ID Front'}
                    </span>
                    <span className="text-[11px] text-text-tertiary">PNG, JPG, PDF</span>
                  </label>

                  <label
                    htmlFor="kyc-back-file"
                    className="cursor-pointer bg-surface-canvas hover:bg-surface-warm border border-dashed border-amber-star/50 transition-colors rounded-lg p-4 text-center flex flex-col items-center justify-center gap-1.5"
                  >
                    <input
                      id="kyc-back-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={(e) => setCniBackFile(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                    <span className="material-symbols-outlined text-[22px] text-primary-container">credit_card</span>
                    <span className="text-xs font-semibold text-primary">
                      {cniBackFile
                        ? cniBackFile.name
                        : lang === 'ar'
                        ? 'الوجه الخلفي للبطاقة (Verso)'
                        : lang === 'fr'
                        ? 'Verso CNI'
                        : 'Biometric ID Back'}
                    </span>
                    <span className="text-[11px] text-text-tertiary">PNG, JPG, PDF</span>
                  </label>
                </div>

                {accountType === 'company' && (
                  <label
                    htmlFor="kyc-artisan-file"
                    className="cursor-pointer bg-surface-canvas hover:bg-surface-warm border border-dashed border-amber-star/50 transition-colors rounded-lg p-3.5 text-center flex items-center justify-center gap-2"
                  >
                    <input
                      id="kyc-artisan-file"
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={(e) => setArtisanCardFile(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                    <span className="material-symbols-outlined text-[20px] text-primary-container">folder_managed</span>
                    <span className="text-xs font-semibold text-primary">
                      {artisanCardFile
                        ? artisanCardFile.name
                        : lang === 'ar'
                        ? 'السجل التجاري أو بطاقة الحرفي (اختياري)'
                        : lang === 'fr'
                        ? 'Registre de commerce / Carte artisan (optionnel)'
                        : 'Trade Register / Artisan Card (optional)'}
                    </span>
                  </label>
                )}
              </div>
            </div>

            {/* Agreement */}
            <label className="flex items-start gap-3 cursor-pointer min-h-[44px] py-1">
              <input
                type="checkbox"
                checked={accountType === 'company' ? compAgree : indAgree}
                onChange={(e) =>
                  accountType === 'company'
                    ? setCompAgree(e.target.checked)
                    : setIndAgree(e.target.checked)
                }
                className="mt-1 w-4 h-4 rounded text-primary-container focus:ring-primary-container cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                {lang === 'ar'
                  ? 'أوافق على شروط استخدام الحرفيين وسياسة الخصوصية الخاصة بمنصة اقضيلي.'
                  : lang === 'fr'
                  ? 'J’accepte les conditions d’utilisation Pro et la politique de confidentialité.'
                  : 'I agree to the Eqdili Pro Terms of Service and Privacy Policy.'}
              </span>
            </label>

            {/* Submit CTA */}
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] bg-primary-container hover:bg-forest-dark text-on-primary font-bold text-sm sm:text-base py-3.5 px-6 rounded-lg transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:opacity-50 cursor-pointer"
            >
              <span>
                {loading
                  ? t.loading
                  : lang === 'ar'
                  ? 'إرسال طلب التسجيل'
                  : lang === 'fr'
                  ? 'Créer mon compte Pro'
                  : 'Create My Pro Account'}
              </span>
              <span className="material-symbols-outlined text-[18px]">
                {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
              </span>
            </button>
          </form>
        </div>

        {/* Cross-Links */}
        <div className="w-full max-w-[540px] flex flex-col items-center gap-2 text-center mb-4">
          <div className="flex items-center gap-2 min-h-[40px]">
            <span className="text-sm text-text-secondary">{t.haveAccount}</span>
            <Link
              href={`/${lang}/auth/login?role=pro`}
              className="text-sm font-bold text-primary-container hover:text-brand-emerald underline underline-offset-4"
            >
              {t.loginBtn}
            </Link>
          </div>
          <div className="flex items-center gap-2 min-h-[40px]">
            <span className="text-sm text-text-tertiary">
              {lang === 'ar'
                ? 'تبحث عن حرفي لمنزلك؟'
                : lang === 'fr'
                ? 'Vous cherchez un artisan ?'
                : 'Looking for a home repair pro?'}
            </span>
            <Link href={`/${lang}/auth/register`} className="text-sm font-semibold text-secondary hover:underline">
              {lang === 'ar'
                ? 'سجل كزبون'
                : lang === 'fr'
                ? 'S’inscrire comme client'
                : 'Register as a Customer'}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function ProRegisterPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO']} allowGuest={true}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ProRegisterContent />
      </Suspense>
    </RoleGuard>
  );
}
