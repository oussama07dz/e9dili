'use client';

import React, { useState, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage } from '@/lib/translations';
import { registerUser, setAuthSession, resolveSafeRoleRedirect } from '@/lib/api';
import { getErrorMessage } from '@/lib/types';
import GoogleAuthButton from '@/components/GoogleAuthButton';

function normalizeAlgerianPhone(raw: string): string | undefined {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.startsWith('213') && digits.length >= 12) return `+${digits.slice(0, 12)}`;
  if (digits.startsWith('0') && digits.length === 10) return `+213${digits.slice(1)}`;
  if (digits.length === 9) return `+213${digits}`;
  return `+213${digits}`;
}

function RegisterContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const rawRedirect = searchParams.get('redirect');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordStrength = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[0-9]/.test(password) && /[a-zA-Z\u0600-\u06FF]/.test(password)) score += 1;
    if (/[^A-Za-z0-9\u0600-\u06FF]/.test(password) && password.length >= 10) score += 1;
    return Math.max(score, password.length >= 6 ? 1 : 0);
  }, [password]);

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسمك الكامل' : 'Please enter your full name');
      return;
    }

    if (!email.trim() && !phoneNumber.trim()) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف'
          : 'Please enter an email or phone number'
      );
      return;
    }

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

    if (!agreeTerms) {
      setError(
        lang === 'ar'
          ? 'يجب الموافقة على شروط الاستخدام وسياسة الخصوصية'
          : lang === 'fr'
          ? 'Vous devez accepter les conditions d’utilisation et la politique de confidentialité'
          : 'You must agree to the Terms of Service and Privacy Policy'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await registerUser({
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        phoneNumber: normalizeAlgerianPhone(phoneNumber),
        password,
        role: 'CUSTOMER',
        languagePref: lang,
      });

      const token = res.accessToken || res.token;
      if (token) {
        await setAuthSession(token, res.user);
        const trimmedEmail = email.trim();
        if (trimmedEmail) {
          const sentParam = res.verificationEmailSent === false ? '&sent=0' : '';
          router.push(`/${lang}/auth/verify-email?email=${encodeURIComponent(trimmedEmail)}${sentParam}`);
        } else {
          router.push(resolveSafeRoleRedirect(lang, res.user?.role, rawRedirect));
        }
      } else {
        throw new Error(lang === 'ar' ? 'فشل إنشاء الحساب' : 'Registration failed');
      }
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          lang === 'ar' ? 'حدث خطأ أثناء التسجيل' : 'An error occurred during registration',
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-10 bg-background relative overflow-hidden">
      <div className="relative w-full max-w-[540px] mx-auto">
        <div className="absolute -top-12 -end-16 w-64 h-64 bg-secondary-fixed/25 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute -bottom-16 -start-12 w-72 h-72 bg-primary-fixed/30 rounded-full blur-3xl pointer-events-none -z-10" />

        {/* Main Registration Card (Stitch 06) */}
        <div className="bg-surface-canvas rounded-xl shadow-[0_12px_40px_-6px_rgba(11,59,72,0.08),0_4px_16px_-2px_rgba(0,0,0,0.04)] border border-border-subtle/60 px-6 sm:px-10 py-8 sm:py-10">
          {/* Header Block */}
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-tint-teal text-primary-container mb-4">
              <span
                className="material-symbols-outlined text-[26px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                home_repair_service
              </span>
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-primary leading-tight">
              {lang === 'ar'
                ? 'إنشاء حساب زبون'
                : lang === 'fr'
                ? 'Créer un compte client'
                : 'Create a customer account'}
            </h1>
            <div className="mt-3 inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-surface-tint-teal text-primary-container text-xs sm:text-sm font-medium">
              <span
                className="material-symbols-outlined text-[16px] text-amber-star"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified_user
              </span>
              <span>{t.clientPhoneMasked}</span>
            </div>
          </div>

          {/* Google Sign Up */}
          <GoogleAuthButton
            lang={lang}
            role="CUSTOMER"
            redirectUrl={rawRedirect || undefined}
            onError={(msg) => setError(msg)}
          />

          {/* Divider */}
          <div className="relative flex items-center justify-center my-6">
            <div className="w-full h-[1px] bg-surface-container-highest" />
            <span className="absolute bg-surface-canvas px-3 text-xs font-medium text-text-tertiary">
              {lang === 'ar'
                ? 'أو التسجيل بالبريد الإلكتروني'
                : lang === 'fr'
                ? 'Ou avec votre e-mail'
                : 'Or register with email'}
            </span>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Registration Form */}
          <form onSubmit={handleRegister} className="space-y-4">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1.5" htmlFor="fullName">
                {t.fullNameLabel}
              </label>
              <div className="relative flex items-center">
                <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    person
                  </span>
                </span>
                <input
                  id="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: أمين بن علي' : 'Amine Benali'}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas rounded-lg ps-11 pe-4 py-3 text-sm text-on-surface placeholder:text-text-tertiary border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none transition-all"
                />
              </div>
            </div>

            {/* Algerian E.164 Phone */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-text-primary" htmlFor="phone">
                  {t.phoneLabel}
                </label>
                <span className="text-xs text-text-tertiary" dir="ltr">
                  +213 5XX XX XX XX
                </span>
              </div>
              <div className="relative flex items-center" dir="ltr">
                <div className="flex items-center gap-1.5 min-h-[46px] px-3 bg-surface-container rounded-l-lg border border-r-0 border-border-subtle text-sm font-semibold text-primary select-none">
                  <span>🇩🇿</span>
                  <span>+213</span>
                </div>
                <input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="555 12 34 56"
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas rounded-r-lg px-3.5 py-3 text-sm text-on-surface placeholder:text-text-tertiary border border-border-subtle focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none transition-all ltr-override"
                />
              </div>
              <p className="mt-1 text-xs text-text-secondary">
                {lang === 'ar'
                  ? 'أدخل 9 أرقام تبدأ بـ 5 أو 6 أو 7 (مثال: 555123456)'
                  : lang === 'fr'
                  ? '9 chiffres commençant par 5, 6 ou 7'
                  : '9 digits starting with 5, 6, or 7 (e.g. 555123456)'}
              </p>
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1.5" htmlFor="email">
                {lang === 'ar' ? 'البريد الإلكتروني' : lang === 'fr' ? 'Adresse e-mail' : 'Email Address'}
              </label>
              <div className="relative flex items-center" dir="ltr">
                <span className="absolute left-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    mail
                  </span>
                </span>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amine@example.com"
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas rounded-lg pl-11 pr-4 py-3 text-sm text-on-surface placeholder:text-text-tertiary border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none transition-all ltr-override"
                />
              </div>
            </div>

            {/* Password + Strength Meter */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-text-primary" htmlFor="password">
                  {t.passwordLabel}
                </label>
                <span
                  className={`text-xs font-medium ${
                    passwordStrength === 0
                      ? 'text-text-tertiary'
                      : passwordStrength === 1
                      ? 'text-error'
                      : passwordStrength === 2
                      ? 'text-amber-star'
                      : 'text-secondary'
                  }`}
                >
                  {password.length === 0
                    ? lang === 'ar'
                      ? '8 أحرف على الأقل'
                      : lang === 'fr'
                      ? 'Min. 8 caractères'
                      : 'Min. 8 characters'
                    : passwordStrength === 1
                    ? lang === 'ar'
                      ? 'ضعيفة'
                      : lang === 'fr'
                      ? 'Faible'
                      : 'Weak'
                    : passwordStrength === 2
                    ? lang === 'ar'
                      ? 'متوسطة'
                      : lang === 'fr'
                      ? 'Moyenne'
                      : 'Medium'
                    : lang === 'ar'
                    ? 'قوية'
                    : lang === 'fr'
                    ? 'Forte'
                    : 'Strong'}
                </span>
              </div>
              <div className="relative flex items-center">
                <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    lock
                  </span>
                </span>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={lang === 'ar' ? 'أنشئ كلمة مرور قوية' : '••••••••'}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas rounded-lg ps-11 pe-12 py-3 text-sm text-on-surface placeholder:text-text-tertiary border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password"
                  className="absolute end-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-text-tertiary hover:text-text-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                {[1, 2, 3].map((bar) => (
                  <div key={bar} className="h-1.5 flex-1 bg-surface-container rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        passwordStrength >= bar
                          ? passwordStrength === 1
                            ? 'bg-error w-full'
                            : passwordStrength === 2
                            ? 'bg-amber-star w-full'
                            : 'bg-secondary w-full'
                          : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-text-primary" htmlFor="confirmPassword">
                  {t.confirmPassword}
                </label>
                {passwordsMatch && (
                  <span className="text-xs font-medium text-secondary flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px]">check_circle</span>
                    <span>{lang === 'ar' ? 'كلمتا المرور متطابقتان' : 'Identiques'}</span>
                  </span>
                )}
                {passwordsMismatch && (
                  <span className="text-xs font-medium text-error flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px]">error</span>
                    <span>{lang === 'ar' ? 'غير متطابقتين' : 'Différents'}</span>
                  </span>
                )}
              </div>
              <div className="relative flex items-center">
                <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    lock_reset
                  </span>
                </span>
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={lang === 'ar' ? 'أعد إدخال كلمة المرور' : '••••••••'}
                  className="w-full min-h-[46px] bg-surface-subtle focus:bg-surface-canvas rounded-lg ps-11 pe-12 py-3 text-sm text-on-surface placeholder:text-text-tertiary border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label="Toggle confirm password"
                  className="absolute end-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-text-tertiary hover:text-text-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showConfirmPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Terms Acceptance */}
            <div className="pt-1">
              <label className="flex items-start gap-3 min-h-[44px] py-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-border-strong text-primary-container focus:ring-primary-container cursor-pointer"
                />
                <span className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {lang === 'ar'
                    ? 'أوافق على شروط الاستخدام وسياسة الخصوصية لمنصة اقضيلي.'
                    : lang === 'fr'
                    ? 'J’accepte les conditions d’utilisation et la politique de confidentialité.'
                    : 'I agree to the Terms of Service and Privacy Policy.'}
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 bg-primary-container hover:bg-brand-emerald text-on-primary py-3.5 px-6 rounded-lg text-[15px] font-semibold shadow-md hover:shadow-lg active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
              >
                <span>{loading ? t.loading : t.signupBtn}</span>
                <span className="material-symbols-outlined text-[18px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </button>
            </div>
          </form>

          {/* Cross-links */}
          <div className="mt-7 pt-6 border-t border-border-subtle/70 bg-surface-warm -mx-6 sm:-mx-10 px-6 sm:px-10 -mb-8 sm:-mb-10 pb-6 rounded-b-xl space-y-4">
            <div className="text-center">
              <p className="text-sm text-text-secondary">
                {t.haveAccount}{' '}
                <Link
                  href={`/${lang}/auth/login`}
                  className="font-semibold text-primary hover:text-secondary underline underline-offset-2 transition-colors ms-1"
                >
                  {t.loginBtn}
                </Link>
              </p>
            </div>

            <Link
              href={`/${lang}/auth/register/pro`}
              className="flex items-center justify-between min-h-[52px] p-3.5 bg-surface-canvas rounded-lg border border-border-subtle/80 shadow-sm hover:shadow transition-all group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-surface-tint-teal flex items-center justify-center text-primary-container group-hover:scale-105 transition-transform">
                  <span className="material-symbols-outlined text-[20px]">construction</span>
                </div>
                <div className="text-start">
                  <span className="block text-sm font-semibold text-text-primary group-hover:text-primary">
                    {lang === 'ar'
                      ? 'هل أنت حرفي؟ سجّل كحرفي'
                      : lang === 'fr'
                      ? 'Vous êtes artisan ? Inscrivez-vous comme Pro'
                      : 'Are you an artisan? Register as a Pro'}
                  </span>
                  <span className="block text-xs text-text-secondary">
                    {lang === 'ar'
                      ? 'استقبل طلبات الزبائن في ولايتك'
                      : lang === 'fr'
                      ? 'Recevez les demandes dans votre wilaya'
                      : 'Receive customer repair requests in your wilaya'}
                  </span>
                </div>
              </div>
              <span className="material-symbols-outlined text-text-tertiary group-hover:text-primary transition-all text-[20px]">
                {lang === 'ar' ? 'chevron_left' : 'chevron_right'}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
