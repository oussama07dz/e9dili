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
  registerUser,
  uploadFile,
  updateProProfile,
  submitKyc,
  fetchWilayas,
  fetchCommunes,
  fetchServices,
  setAuthSession,
  resolveSafeRoleRedirect,
} from '@/lib/api';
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
  const [wilayas, setWilayas] = useState<any[]>([]);
  const [communes, setCommunes] = useState<any[]>([]);
  const [servicesList, setServicesList] = useState<any[]>([]);

  const [selectedWilaya, setSelectedWilaya] = useState<number>(7);
  const [selectedCommune, setSelectedCommune] = useState<number>(1);
  const [selectedServiceSlug, setSelectedServiceSlug] = useState<string>('reparation-fuite-eau');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Individual fields
  const [indName, setIndName] = useState('');
  const [indEmail, setIndEmail] = useState('');
  const [indPhone, setIndPhone] = useState('');
  const [indIdFileUrl, setIndIdFileUrl] = useState('');
  const [indIdFileName, setIndIdFileName] = useState('');
  const [indAgree, setIndAgree] = useState(false);

  // Company fields
  const [compName, setCompName] = useState('');
  const [compEmail, setCompEmail] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compRepName, setCompRepName] = useState('');
  const [compTaxId, setCompTaxId] = useState('');
  const [compRcFileUrl, setCompRcFileUrl] = useState('');
  const [compRcFileName, setCompRcFileName] = useState('');
  const [compAgree, setCompAgree] = useState(false);

  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    const savedUserStr = localStorage.getItem('eqdili_user');
    if (savedToken && savedUserStr) {
      try {
        const savedUser = JSON.parse(savedUserStr);
        if (savedUser.role === 'ADMIN') {
          router.replace(`/${lang}/admin?notice=unauthorized`);
          return;
        }
        if (savedUser.role === 'PRO' && savedUser.proProfile?.communeId) {
          router.push(`/${lang}/pro`);
          return;
        }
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
      } catch {
        // ignore
      }
    }
  }, [lang, router]);

  useEffect(() => {
    Promise.all([fetchWilayas(false), fetchServices()])
      .then(([wList, sList]) => {
        let initCode = 7;
        if (Array.isArray(wList) && wList.length > 0) {
          setWilayas(wList);
          const activeW = wList.find((w: any) => w.isActive) || wList[0];
          initCode = activeW ? activeW.code : wList[0].code;
          setSelectedWilaya(initCode);
        }
        if (Array.isArray(sList) && sList.length > 0) {
          setServicesList(sList);
          setSelectedServiceSlug(sList[0].slug);
        }
        return fetchCommunes(initCode);
      })
      .then((cList) => {
        if (Array.isArray(cList) && cList.length > 0) {
          setCommunes(cList);
          setSelectedCommune(cList[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleWilayaChange = async (code: number) => {
    setSelectedWilaya(code);
    try {
      const cList = await fetchCommunes(code);
      if (Array.isArray(cList) && cList.length > 0) {
        setCommunes(cList);
        setSelectedCommune(cList[0].id);
      } else {
        setCommunes([]);
      }
    } catch {
      setCommunes([]);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'individual' | 'company'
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
      setError(err.message || (lang === 'ar' ? 'فشل تحميل الملف' : 'File upload failed'));
    } finally {
      setUploadingDoc(false);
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
    const documentUrl = isCompany ? compRcFileUrl : indIdFileUrl;

    if (isCompany && !compName.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسم الشركة أو المؤسسة' : 'Please enter business name');
      return;
    }
    if (!fullName) {
      setError(lang === 'ar' ? 'يرجى إدخال الاسم الكامل' : 'Please enter full name');
      return;
    }
    if (!phoneRaw || phoneRaw.replace(/\D/g, '').length < 9) {
      setError(lang === 'ar' ? 'يرجى إدخال رقم هاتف جزائري صحيح' : 'Please enter a valid mobile number');
      return;
    }
    if (!isGoogleAuthed) {
      if (password.length < 6) {
        setError(lang === 'ar' ? 'كلمة المرور يجب أن لا تقل عن 6 أحرف' : 'Password must be at least 6 characters');
        return;
      }
      if (password !== confirmPassword) {
        setError(lang === 'ar' ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match');
        return;
      }
    }
    if (!agree) {
      setError(lang === 'ar' ? 'يرجى الموافقة على شروط الاستخدام' : 'Please accept the terms');
      return;
    }

    setLoading(true);
    try {
      let token = localStorage.getItem('eqdili_token');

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
        if (!token) throw new Error('Account creation failed');
        setAuthSession(token, { ...regRes.user, role: 'PRO' });
      }

      if (!token) throw new Error('Session expired, please log in again');

      const serviceObj = servicesList.find((s) => s.slug === selectedServiceSlug);
      const businessName = isCompany
        ? compName.trim()
        : `${fullName} (${formatServiceName(serviceObj || { slug: selectedServiceSlug }, lang)})`;

      const updatedProfile = await updateProProfile(
        {
          businessName,
          bio: isCompany
            ? `${compName} — ${formatServiceName(serviceObj || { slug: selectedServiceSlug }, lang)}`
            : `${formatServiceName(serviceObj || { slug: selectedServiceSlug }, lang)}`,
          phoneNumber: phone,
          wilayaCode: Number(selectedWilaya),
          communeId: Number(selectedCommune),
          serviceSlugs: [selectedServiceSlug],
          coverageRadiusKm: isCompany ? 40 : 25,
        },
        token
      ).catch(() => null);

      if (documentUrl) {
        await submitKyc(
          {
            ninNumber: compTaxId || `NIN-${Date.now().toString().slice(-8)}`,
            idCardFrontUrl: documentUrl,
            idCardBackUrl: documentUrl,
            artisanCardUrl: isCompany ? documentUrl : undefined,
          },
          token
        ).catch(() => null);
      }

      const storedUser = JSON.parse(localStorage.getItem('eqdili_user') || '{}');
      const nextToken = updatedProfile?.accessToken || token;
      setAuthSession(nextToken, {
        ...storedUser,
        role: storedUser.role === 'ADMIN' ? 'ADMIN' : 'PRO',
        fullName: storedUser.fullName || fullName,
        phoneNumber: phone || storedUser.phoneNumber,
        proProfile: updatedProfile || storedUser.proProfile,
      });

      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || (lang === 'ar' ? 'حدث خطأ أثناء التسجيل' : 'Registration error'));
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
              <span>{lang === 'ar' ? 'بدون اشتراك شهري' : 'Sans abonnement mensuel'}</span>
            </div>
            <div className="flex items-center gap-1.5 text-text-secondary text-xs sm:text-sm font-medium">
              <span className="material-symbols-outlined text-[18px] text-secondary">payments</span>
              <span>{lang === 'ar' ? 'دفع نقدي 100%' : 'Paiement cash 100%'}</span>
            </div>
            <div className="flex items-center gap-1.5 text-text-secondary text-xs sm:text-sm font-medium">
              <span className="material-symbols-outlined text-[18px] text-secondary">location_on</span>
              <span>{lang === 'ar' ? 'طلبات في ولايتك' : 'Demandes locales'}</span>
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
                  {lang === 'ar' ? 'أو عبر البريد الإلكتروني' : 'Ou par e-mail'}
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
                    {lang === 'ar' ? 'عمل فردي / تقني مستقل' : 'Technicien individuel'}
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
                    {lang === 'ar' ? 'فريق عمل أو مؤسسة مسجلة' : 'Équipe ou société enregistrée'}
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
                    {lang === 'ar' ? 'اسم الشركة أو المؤسسة' : 'Nom de l’entreprise'} <span className="text-error">*</span>
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute start-3.5 top-1/2 -translate-y-1/2 text-text-tertiary text-[20px]">
                      apartment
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
                    {lang === 'ar' ? 'البريد الإلكتروني المهني' : 'E-mail professionnel'}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute start-3.5 top-1/2 -translate-y-1/2 text-text-tertiary text-[20px]">
                      mail
                    </span>
                    <input
                      type="email"
                      value={compEmail}
                      onChange={(e) => setCompEmail(e.target.value)}
                      placeholder="contact@company.dz"
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg ps-10 pe-4 py-2.5 text-sm outline-none ltr-override"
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
                    <span className="material-symbols-outlined absolute start-3.5 top-1/2 -translate-y-1/2 text-text-tertiary text-[20px]">
                      badge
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
                    {lang === 'ar' ? 'البريد الإلكتروني' : 'Adresse e-mail'}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute start-3.5 top-1/2 -translate-y-1/2 text-text-tertiary text-[20px]">
                      mail
                    </span>
                    <input
                      type="email"
                      value={indEmail}
                      onChange={(e) => setIndEmail(e.target.value)}
                      placeholder="karim.pro@example.com"
                      className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg ps-10 pe-4 py-2.5 text-sm outline-none ltr-override"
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
                  {lang === 'ar' ? 'التخصص الرئيسي' : 'Spécialité'} <span className="text-error">*</span>
                </label>
                <select
                  value={selectedServiceSlug}
                  onChange={(e) => setSelectedServiceSlug(e.target.value)}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
                  {servicesList.map((s) => (
                    <option key={s.slug} value={s.slug}>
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
                  onChange={(e) => handleWilayaChange(Number(e.target.value))}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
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
                  onChange={(e) => setSelectedCommune(Number(e.target.value))}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-3 py-2.5 text-sm outline-none cursor-pointer"
                >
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
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={lang === 'ar' ? '6 أحرف على الأقل' : 'Min. 6 caractères'}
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
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={lang === 'ar' ? 'أعد كتابة كلمة المرور' : 'Confirmer'}
                    className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas border border-transparent focus:border-primary-container rounded-lg px-4 py-2.5 text-sm outline-none"
                  />
                </div>
              </div>
            )}

            {/* Biometric KYC & Verification Section (Restrained Amber Accent) */}
            <div className="pt-2">
              <div className="rounded-xl border border-amber-star/40 bg-amber-bg/40 p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-bg text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">verified_user</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-on-tertiary-fixed">
                      {accountType === 'company'
                        ? lang === 'ar' ? 'التحقق من السجل التجاري والهوية' : 'Vérification Registre & Identité'
                        : lang === 'ar' ? 'التحقق من الهوية (KYC)' : 'Vérification d’identité (KYC)'}
                    </h3>
                    <p className="text-xs text-on-tertiary-fixed-variant mt-0.5 leading-relaxed">
                      {lang === 'ar'
                        ? 'تتم مراجعة الوثائق يدوياً من طرف فريقنا قبل تفعيل الحساب لضمان ثقة وأمان الزبائن.'
                        : 'Les documents sont vérifiés manuellement avant l’activation de votre compte.'}
                    </p>
                  </div>
                </div>

                {accountType === 'company' && (
                  <input
                    type="text"
                    value={compTaxId}
                    onChange={(e) => setCompTaxId(e.target.value)}
                    placeholder={lang === 'ar' ? 'رقم السجل التجاري / NIF (اختياري)' : 'N° Registre Commerce (optionnel)'}
                    className="w-full min-h-[42px] bg-surface-canvas border border-amber-star/30 rounded-lg px-3.5 text-xs outline-none"
                  />
                )}

                <div className="relative group cursor-pointer bg-surface-canvas hover:bg-surface-warm border border-dashed border-amber-star/50 transition-colors rounded-lg p-5 text-center flex flex-col items-center justify-center">
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={(e) => handleFileUpload(e, accountType)}
                    disabled={uploadingDoc}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  <span className="material-symbols-outlined text-[26px] text-primary-container mb-2">
                    {uploadingDoc ? 'hourglass_top' : accountType === 'company' ? 'folder_managed' : 'cloud_upload'}
                  </span>
                  <p className="text-sm font-semibold text-primary mb-1">
                    {uploadingDoc
                      ? t.loading
                      : accountType === 'company'
                      ? lang === 'ar' ? 'رفع السجل التجاري أو البطاقة البيومترية' : 'Téléverser RC ou Carte Nationale'
                      : lang === 'ar' ? 'رفع البطاقة البيومترية (CNI)' : 'Téléverser votre Carte Nationale (CNI)'}
                  </p>
                  <p className="text-xs text-text-secondary">
                    PNG, JPG, PDF
                  </p>

                  {(accountType === 'company' ? compRcFileName : indIdFileName) && (
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-tint-teal text-brand-emerald border border-secondary-fixed">
                      <span className="material-symbols-outlined text-[16px]">check_circle</span>
                      <span className="text-xs font-semibold truncate max-w-[240px]">
                        {accountType === 'company' ? compRcFileName : indIdFileName}
                      </span>
                    </div>
                  )}
                </div>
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
                  : 'J’accepte les conditions d’utilisation Pro et la politique de confidentialité.'}
              </span>
            </label>

            {/* Submit CTA */}
            <button
              type="submit"
              disabled={loading || uploadingDoc}
              className="w-full min-h-[48px] bg-primary-container hover:bg-forest-dark text-on-primary font-bold text-sm sm:text-base py-3.5 px-6 rounded-lg transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-md disabled:opacity-50 cursor-pointer"
            >
              <span>
                {loading
                  ? t.loading
                  : lang === 'ar'
                  ? 'إرسال طلب التسجيل'
                  : 'Créer mon compte Pro'}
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
              {lang === 'ar' ? 'تبحث عن حرفي لمنزلك؟' : 'Vous cherchez un artisan ?'}
            </span>
            <Link href={`/${lang}/auth/register`} className="text-sm font-semibold text-secondary hover:underline">
              {lang === 'ar' ? 'سجل كزبون' : 'S’inscrire comme client'}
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
