'use client';

import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import { registerUser, setAuthSession } from '@/lib/api';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import {
  User,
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
  Building2,
  Check,
  Wrench,
} from 'lucide-react';

function RegisterContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  const isRtl = isRtlLang(lang);
  const redirectUrl = searchParams.get('redirect') || `/${lang}`;

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [optInTips, setOptInTips] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password strength calculation
  const passwordStrength = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 6) score += 1;
    if (password.length >= 8 && /[0-9]/.test(password)) score += 1;
    if (/[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
    return score; // 0, 1, 2, 3
  }, [password]);

  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسمك الكامل' : lang === 'fr' ? 'Veuillez saisir votre nom complet' : 'Please enter your full name');
      return;
    }

    if (!email.trim() && !phoneNumber.trim()) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف'
          : lang === 'fr'
          ? 'Veuillez saisir un e-mail ou un numéro de téléphone'
          : 'Please enter an email or phone number',
      );
      return;
    }

    if (password.length < 6) {
      setError(
        lang === 'ar'
          ? 'كلمة المرور يجب أن لا تقل عن 6 أحرف'
          : lang === 'fr'
          ? 'Le mot de passe doit comporter au moins 6 caractères'
          : 'Password must be at least 6 characters',
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(lang === 'ar' ? 'كلمتا المرور غير متطابقتين' : lang === 'fr' ? 'Les mots de passe ne correspondent pas' : 'Passwords do not match');
      return;
    }

    if (!agreeTerms) {
      setError(
        lang === 'ar'
          ? 'يجب الموافقة على شروط الاستخدام وسياسة الخصوصية'
          : lang === 'fr'
          ? 'Vous devez accepter les conditions d\'utilisation et la politique de confidentialité'
          : 'You must agree to the Terms of Service and Privacy Policy',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await registerUser({
        fullName: fullName.trim(),
        email: email.trim() ? email.trim() : undefined,
        phoneNumber: phoneNumber.trim() ? phoneNumber.trim() : undefined,
        password,
        role: 'CUSTOMER',
        languagePref: lang,
      });

      const token = res.accessToken || res.token;
      if (token) {
        setAuthSession(token, res.user);
        router.push(redirectUrl);
      } else {
        throw new Error(lang === 'ar' ? 'فشل إنشاء الحساب' : lang === 'fr' ? 'Échec de la création du compte' : 'Registration failed');
      }
    } catch (err: any) {
      setError(err.message || (lang === 'ar' ? 'حدث خطأ أثناء التسجيل' : lang === 'fr' ? 'Une erreur est survenue lors de l\'inscription' : 'An error occurred during registration'));
    } finally {
      setLoading(false);
    }
  };



  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col justify-center items-center px-4 py-10 bg-background">
      <div className="w-full max-w-[540px] mx-auto">
        {/* Header Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary-container/40 text-brand-emerald mb-3">
            <User className="w-4 h-4 text-brand-emerald" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              {lang === 'ar' ? 'حساب زبون جديد' : lang === 'fr' ? 'Compte Client Gratuit' : 'Free Customer Account'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
            {lang === 'ar' ? 'انضم إلى اقضيلي اليوم' : lang === 'fr' ? 'Rejoignez Eqdili dès aujourd’hui' : 'Join Eqdili Today'}
          </h1>
          <p className="text-sm text-text-secondary mt-1.5 max-w-md mx-auto">
            {lang === 'ar'
              ? 'اعثر على أفضل الحرفيين المؤهلين لجميع إصلاحات وأعمال منزلك بسهولة وأمان'
              : lang === 'fr'
              ? 'Trouvez les meilleurs artisans qualifiés pour tous vos projets et dépannages à domicile'
              : 'Find the best qualified artisans for all your home repairs safely and easily'}
          </p>
        </div>

        {/* Role Switcher Tabs (Client vs Pro) */}
        <div className="grid grid-cols-2 gap-2 p-1.5 mb-6 rounded-2xl bg-surface-container-low border border-border-subtle">
          <div className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-surface-canvas shadow-xs border border-border-subtle/80 text-primary font-bold text-xs sm:text-sm">
            <User className="w-4 h-4 text-brand-emerald shrink-0" />
            <span className="truncate">
              {lang === 'ar' ? 'حساب زبون (أفراد)' : lang === 'fr' ? 'Compte Client' : 'Customer Account'}
            </span>
          </div>
          <Link
            href={`/${lang}/auth/register/pro`}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-text-secondary hover:text-primary hover:bg-surface-canvas/60 font-semibold text-xs sm:text-sm transition-all"
          >
            <Wrench className="w-4 h-4 text-secondary shrink-0" />
            <span className="truncate">
              {lang === 'ar' ? 'حساب مهني (حرفي / شركة)' : lang === 'fr' ? 'Compte Pro (Artisan / Société)' : 'Pro (Artisan / Company)'}
            </span>
          </Link>
        </div>

        {/* Auth Card */}
        <div className="bg-surface-canvas rounded-2xl border border-border-subtle shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] p-6 sm:p-8">
          {/* Error Alert */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 1-Click Google Sign Up */}
          <GoogleAuthButton
            lang={lang}
            mode="signup"
            role="CUSTOMER"
            redirectUrl={redirectUrl}
            onError={(err) => setError(err)}
            onLoadingChange={(isLoading) => setLoading(isLoading)}
          />

          {/* Divider */}
          <div className="relative my-6 text-center">
            <hr className="border-border-subtle" />
            <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-surface-canvas px-3 text-xs text-text-tertiary">
              {lang === 'ar' ? 'أو عبر البريد / رقم الهاتف' : lang === 'fr' ? 'ou par e-mail / téléphone' : 'or via email / phone'}
            </span>
          </div>

          {/* Registration Form */}
          <form onSubmit={handleRegister} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1.5">
                {lang === 'ar' ? 'الاسم الكامل' : lang === 'fr' ? 'Nom et Prénom' : 'Full Name'}
              </label>
              <div className="relative">
                <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                  <User className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: أحمد بن علي' : lang === 'fr' ? 'ex: Ahmed Benali' : 'e.g. Ahmed Benali'}
                  className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10"
                />
              </div>
            </div>

            {/* Email & Phone grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1.5">
                  {lang === 'ar' ? 'البريد الإلكتروني' : lang === 'fr' ? 'Adresse e-mail' : 'Email Address'}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ahmed@example.com"
                    className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1.5">
                  {t.phoneLabel}
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center bg-surface-subtle rounded-xl px-2.5 py-3 shrink-0 border border-transparent">
                    <span className="text-xs font-semibold text-text-primary font-mono">🇩🇿 +213</span>
                  </div>
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                      <Phone className="w-4 h-4" />
                    </span>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0555 12 34 56"
                      className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Password & Confirm */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1.5">
                  {t.passwordLabel}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-10 rtl:pr-10 rtl:pl-10 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 rtl:left-3.5 rtl:right-auto top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-text-primary">
                    {lang === 'ar' ? 'تأكيد كلمة المرور' : lang === 'fr' ? 'Confirmer mot de passe' : 'Confirm password'}
                  </label>
                  {passwordsMatch && (
                    <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      {lang === 'ar' ? 'متطابقة' : lang === 'fr' ? 'Identique' : 'Match'}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border ${
                      confirmPassword && !passwordsMatch
                        ? 'border-red-400 focus:ring-2 focus:ring-red-200'
                        : 'border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Password Strength Meter */}
            {password && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center gap-1.5">
                  <div
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                      passwordStrength >= 1 ? 'bg-red-500' : 'bg-gray-200'
                    } ${passwordStrength >= 2 ? '!bg-amber-500' : ''} ${
                      passwordStrength >= 3 ? '!bg-emerald-500' : ''
                    }`}
                  />
                  <div
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                      passwordStrength >= 2 ? (passwordStrength === 3 ? 'bg-emerald-500' : 'bg-amber-500') : 'bg-gray-200'
                    }`}
                  />
                  <div
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                      passwordStrength >= 3 ? 'bg-emerald-500' : 'bg-gray-200'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-text-tertiary">
                  {passwordStrength === 1 && (lang === 'ar' ? 'كلمة مرور ضعيفة (أضف أرقاماً وأحرفاً كبيرة)' : lang === 'fr' ? 'Mot de passe faible (ajoutez des chiffres et majuscules)' : 'Weak password (add numbers and uppercase)')}
                  {passwordStrength === 2 && (lang === 'ar' ? 'كلمة مرور مقبولة' : lang === 'fr' ? 'Mot de passe moyen' : 'Medium password')}
                  {passwordStrength === 3 && (lang === 'ar' ? 'كلمة مرور قوية وممتازة' : lang === 'fr' ? 'Mot de passe fort et sécurisé' : 'Strong & secure password')}
                </p>
              </div>
            )}

            {/* Agreement Checkboxes */}
            <div className="space-y-2.5 pt-2">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-primary-container focus:ring-0 accent-primary-container shrink-0"
                />
                <span className="text-xs text-text-secondary leading-relaxed">
                  {lang === 'ar' ? (
                    <>
                      أوافق على{' '}
                      <span className="font-semibold text-primary underline">شروط الاستخدام</span> و{' '}
                      <span className="font-semibold text-primary underline">سياسة الخصوصية</span> لمنصة اقضيلي.
                    </>
                  ) : lang === 'fr' ? (
                    <>
                      J&apos;accepte les{' '}
                      <span className="font-semibold text-primary underline">Conditions Générales</span> et la{' '}
                      <span className="font-semibold text-primary underline">Politique de Confidentialité</span>.
                    </>
                  ) : (
                    <>
                      I accept the{' '}
                      <span className="font-semibold text-primary underline">Terms of Service</span> and the{' '}
                      <span className="font-semibold text-primary underline">Privacy Policy</span>.
                    </>
                  )}
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={optInTips}
                  onChange={(e) => setOptInTips(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-primary-container focus:ring-0 accent-primary-container shrink-0"
                />
                <span className="text-xs text-text-tertiary leading-relaxed">
                  {lang === 'ar'
                    ? 'أرغب في استلام نصائح الصيانة المنزلية والعروض الخاصة عبر البريد الإلكتروني.'
                    : lang === 'fr'
                    ? 'Recevoir les conseils d’entretien et offres exclusives par e-mail.'
                    : 'Receive home repair tips and special offers via email.'}
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-sm font-bold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>{t.signupBtn}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Customer Privacy Seal */}
          <div className="mt-6 pt-5 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-text-tertiary">
            <div className="flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span>{lang === 'ar' ? 'خدمة مجانية 100% للزبائن' : lang === 'fr' ? '100% gratuit pour les clients' : '100% free for customers'}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'رقم هاتفك محمي ولن يظهر إلا بعد قبولك للعرض'
                  : lang === 'fr'
                  ? 'Numéro masqué jusqu’à validation du devis'
                  : 'Phone number masked until quote acceptance'}
              </span>
            </div>
          </div>
        </div>

        {/* Portal Switching Section */}
        <div className="mt-8 space-y-3 text-center">
          <div className="p-4 rounded-xl bg-surface-canvas border border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-text-secondary">
              <div className="w-7 h-7 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                <User className="w-4 h-4" />
              </div>
              <div className="text-start">
                <p className="font-semibold text-text-primary">
                  {lang === 'ar' ? 'لديك حساب بالفعل؟' : lang === 'fr' ? 'Vous avez déjà un compte ?' : 'Already have an account?'}
                </p>
                <p className="text-[11px] text-text-tertiary">
                  {lang === 'ar' ? 'قم بتسجيل الدخول لمتابعة طلباتك السابقة' : lang === 'fr' ? 'Connectez-vous pour suivre vos demandes' : 'Log in to track your requests'}
                </p>
              </div>
            </div>
            <Link
              href={`/${lang}/auth/login`}
              className="px-4 py-2 rounded-lg bg-surface-container-low hover:bg-surface-subtle font-semibold text-brand-emerald hover:text-primary transition-colors text-xs shrink-0"
            >
              {lang === 'ar' ? 'تسجيل الدخول ←' : lang === 'fr' ? 'Se connecter →' : 'Log In →'}
            </Link>
          </div>

          <div className="p-4 rounded-xl bg-surface-tint-teal/60 border border-secondary/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-text-secondary">
              <div className="w-7 h-7 rounded-lg bg-secondary-container text-brand-emerald flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="text-start">
                <p className="font-semibold text-primary">
                  {lang === 'ar' ? 'تريد تقديم خدماتك كحرفي أو شركة؟' : lang === 'fr' ? 'Vous souhaitez proposer vos services ?' : 'Want to offer services as an artisan or business?'}
                </p>
                <p className="text-[11px] text-text-secondary">
                  {lang === 'ar' ? 'سجل في بوابة الحرفيين والشركات وابدأ باستقبال طلبات العمل' : lang === 'fr' ? 'Inscrivez-vous sur l’espace Pro et recevez des chantiers' : 'Register in Pro Portal and start receiving repair leads'}
                </p>
              </div>
            </div>
            <Link
              href={`/${lang}/auth/register/pro`}
              className="px-4 py-2 rounded-lg bg-primary-container text-white hover:bg-brand-emerald font-semibold transition-colors text-xs shrink-0"
            >
              {lang === 'ar' ? 'تسجيل حرفي / شركة ←' : lang === 'fr' ? 'Rejoindre en tant que Pro →' : 'Join as a Pro →'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
