'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage } from '@/lib/translations';
import { loginUser, requestPasswordReset, setAuthSession, resolveSafeRoleRedirect } from '@/lib/api';
import { getErrorMessage, getErrorStatus } from '@/lib/types';
import GoogleAuthButton from '@/components/GoogleAuthButton';

function LoginContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const initialRole = searchParams.get('role') === 'pro' ? 'PRO' : 'CUSTOMER';
  const notice = searchParams.get('notice');
  const [role] = useState<'CUSTOMER' | 'PRO'>(initialRole);

  // Form states
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف وكلمة المرور.'
          : lang === 'fr'
          ? 'Veuillez renseigner votre identifiant et votre mot de passe.'
          : 'Please enter your email or phone number and password.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await loginUser({ identifier: identifier.trim(), password });
      const token = res.accessToken || res.token;
      if (token) {
        await setAuthSession(token, res.user);
        const explicitRedirect = searchParams.get('redirect');
        const target = resolveSafeRoleRedirect(lang, res.user?.role, explicitRedirect);
        router.push(target);
      } else {
        throw new Error(lang === 'ar' ? 'فشل تسجيل الدخول' : 'Login failed');
      }
    } catch (err: unknown) {
      const rawMsg = getErrorMessage(err, '');
      const lowerMsg = rawMsg.toLowerCase();
      if (lowerMsg.includes('invalid credentials') || getErrorStatus(err) === 401) {
        setError(
          lang === 'ar'
            ? 'البريد الإلكتروني / رقم الهاتف أو كلمة المرور غير صحيحة'
            : lang === 'fr'
            ? 'Identifiant ou mot de passe incorrect'
            : 'Invalid email, phone number, or password'
        );
      } else if (lowerMsg.includes('disabled')) {
        setError(
          lang === 'ar'
            ? 'تم تعطيل هذا الحساب. تواصل مع الدعم.'
            : lang === 'fr'
            ? 'Ce compte est désactivé. Contactez le support.'
            : 'This account is disabled. Please contact support.'
        );
      } else {
        setError(
          rawMsg ||
            (lang === 'ar'
              ? 'بيانات الدخول غير صحيحة'
              : lang === 'fr'
              ? 'Identifiants invalides'
              : 'Invalid credentials')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotEmail || !forgotEmail.includes('@')) {
      setForgotError(
        lang === 'ar'
          ? 'يرجى إدخال بريد إلكتروني صحيح'
          : lang === 'fr'
          ? 'Veuillez saisir un e-mail valide'
          : 'Please enter a valid email address'
      );
      return;
    }
    setForgotLoading(true);
    try {
      await requestPasswordReset(forgotEmail.trim());
      setForgotSuccess(true);
    } catch (err: unknown) {
      setForgotError(
        getErrorMessage(err, lang === 'ar' ? 'خطأ في إرسال الرابط' : 'Error sending reset link')
      );
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-10 sm:py-12 bg-surface-warm relative overflow-hidden">
      <div className="flex flex-col w-full items-center justify-center relative z-10">
        {/* Subtle Ambient Glows */}
        <div className="absolute -top-28 -end-28 w-80 h-80 rounded-full bg-secondary-fixed/25 blur-3xl pointer-events-none -z-10" />
        <div className="absolute -bottom-28 -start-28 w-80 h-80 rounded-full bg-surface-tint-teal/70 blur-3xl pointer-events-none -z-10" />

        {/* Main Auth Card Container (Stitch 08) */}
        <div className="w-full max-w-[480px] bg-surface-canvas rounded-xl border border-border-subtle/80 shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] px-6 sm:px-8 py-8 sm:py-10">
          {/* Header Zone */}
          <div className="text-center mb-7">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-tint-teal text-primary-container mb-4 shadow-sm">
              <span
                className="material-symbols-outlined text-[26px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                verified_user
              </span>
            </div>
            <h1 className="text-2xl font-bold text-primary-container mb-2">
              {lang === 'ar'
                ? 'تسجيل الدخول إلى اقضيلي'
                : lang === 'fr'
                ? 'Connexion à Eqdili'
                : 'Sign in to Eqdili'}
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {lang === 'ar'
                ? 'تواصل مع حرفيين موثوقين وتابع طلباتك بكل أمان'
                : lang === 'fr'
                ? 'Connectez-vous avec des artisans vérifiés et suivez vos demandes'
                : 'Connect with verified pros and track your requests safely'}
            </p>
          </div>

          {/* Google Social Auth */}
          <div className="flex flex-col gap-3">
            <GoogleAuthButton
              lang={lang}
              role={role}
              redirectUrl={searchParams.get('redirect') || undefined}
              onError={(msg) => setError(msg)}
            />
          </div>

          {/* Divider */}
          <div className="relative flex items-center justify-center my-6">
            <div className="w-full h-px bg-border-subtle" />
            <span className="absolute bg-surface-canvas px-3 text-xs font-medium text-text-tertiary">
              {lang === 'ar'
                ? 'أو عبر البريد الإلكتروني أو الهاتف'
                : lang === 'fr'
                ? 'Ou par e-mail ou téléphone'
                : 'Or via email or phone'}
            </span>
          </div>

          {notice && (
            <div className="mb-4 p-3 rounded-lg bg-amber-bg/70 border border-amber-star/40 text-on-tertiary-fixed text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">lock</span>
              <span>
                {notice === 'admin_only'
                  ? lang === 'ar'
                    ? 'هذه الصفحة مخصصة لمسؤولي المنصة (ADMIN). يرجى تسجيل الدخول بحساب مسؤول.'
                    : lang === 'fr'
                    ? 'Accès réservé aux administrateurs. Veuillez vous connecter avec un compte ADMIN.'
                    : 'Administrator credentials required to access this page.'
                  : notice === 'session_expired'
                  ? lang === 'ar'
                    ? 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.'
                    : lang === 'fr'
                    ? 'Session expirée. Veuillez vous reconnecter.'
                    : 'Your session has expired. Please sign in again.'
                  : lang === 'ar'
                  ? 'يرجى تسجيل الدخول للمتابعة إلى هذه الصفحة.'
                  : lang === 'fr'
                  ? 'Veuillez vous connecter pour accéder à cette page.'
                  : 'Please sign in to access this page.'}
              </span>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {/* Form Section */}
          <form onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
            <div>
              <label
                htmlFor="identifierInput"
                className="block text-[13px] font-medium text-text-primary mb-1.5"
              >
                {t.emailOrPhoneLabel}
              </label>
              <div className="relative flex items-center">
                <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    person
                  </span>
                </span>
                <input
                  id="identifierInput"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="example@email.com / 0550 12 34 56"
                  required
                  className="w-full min-h-[46px] ps-11 pe-4 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="passwordInput"
                className="block text-[13px] font-medium text-text-primary mb-1.5"
              >
                {t.passwordLabel}
              </label>
              <div className="relative flex items-center">
                <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    lock
                  </span>
                </span>
                <input
                  id="passwordInput"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={lang === 'ar' ? 'أدخل كلمة المرور' : '••••••••'}
                  required
                  className="w-full min-h-[46px] ps-11 pe-12 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={lang === 'ar' ? 'إظهار أو إخفاء كلمة المرور' : 'Toggle password'}
                  className="absolute end-1.5 min-w-[40px] min-h-[40px] text-text-tertiary hover:text-primary-container transition-colors flex items-center justify-center rounded-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Options Row */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-border-strong text-primary-container focus:ring-primary-container cursor-pointer accent-primary-container"
                />
                <span className="text-sm text-text-secondary">
                  {lang === 'ar' ? 'تذكرني' : lang === 'fr' ? 'Se souvenir de moi' : 'Remember me'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotError(null);
                  setForgotSuccess(false);
                  setForgotOpen(true);
                }}
                className="min-h-[44px] flex items-center text-[13px] font-medium text-primary-container hover:text-brand-emerald hover:underline transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'نسيت كلمة المرور؟' : lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
              </button>
            </div>

            {/* Primary CTA */}
            <button
              type="submit"
              disabled={loading}
              className="mt-1 w-full min-h-[48px] py-3 px-6 rounded-lg bg-primary-container hover:bg-forest-dark text-on-primary font-semibold text-[15px] transition-all shadow-md hover:shadow-lg active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? t.loading : t.loginBtn}</span>
              <span className="material-symbols-outlined text-[18px]">
                {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
              </span>
            </button>
          </form>

          {/* Cross-links & Trust Footer inside Card */}
          <div className="text-center mt-6 pt-5 bg-surface-container-low -mx-6 sm:-mx-8 -mb-8 sm:-mb-10 px-6 sm:px-8 pb-7 rounded-b-xl border-t border-border-subtle/60">
            <p className="text-sm text-text-secondary">
              {t.noAccount}{' '}
              <Link
                href={`/${lang}/auth/register`}
                className="inline-flex items-center min-h-[44px] font-semibold text-primary-container hover:text-brand-emerald hover:underline transition-colors ms-1"
              >
                {t.signupBtn}
              </Link>
            </p>

            {/* Pro Sign Up Switcher */}
            <div className="mt-2 pt-3 border-t border-border-subtle/60 flex flex-col items-center justify-center gap-1.5">
              <span className="text-xs text-text-tertiary">
                {lang === 'ar'
                  ? 'هل أنت حرفي أو صاحب مؤسسة؟'
                  : lang === 'fr'
                  ? 'Vous êtes artisan ou entreprise ?'
                  : 'Are you an artisan or business?'}
              </span>
              <Link
                href={`/${lang}/auth/register/pro`}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-surface-canvas border border-border-subtle hover:bg-surface-subtle text-[13px] text-secondary hover:text-brand-emerald font-semibold transition-all shadow-sm group"
              >
                <span>
                  {lang === 'ar'
                    ? 'تسجيل كحرفي أو مؤسسة'
                    : lang === 'fr'
                    ? 'S’inscrire comme Artisan / Pro'
                    : 'Register as Pro / Business'}
                </span>
                <span className="material-symbols-outlined text-[16px]">
                  {lang === 'ar' ? 'west' : 'east'}
                </span>
              </Link>
            </div>

            {/* Trust Badges */}
            <div className="mt-5 pt-3 flex flex-col items-center justify-center gap-2 text-text-tertiary">
              <div className="flex items-center gap-4 text-center text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-primary-container">lock</span>
                  <span>
                    {lang === 'ar'
                      ? 'اتصال مشفر وآمن'
                      : lang === 'fr'
                      ? 'Connexion sécurisée'
                      : 'Secure Connection'}
                  </span>
                </div>
                <span className="w-1 h-1 rounded-full bg-border-strong" />
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined text-[16px] text-amber-star"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    verified
                  </span>
                  <span>
                    {lang === 'ar' ? 'حساب محمي' : lang === 'fr' ? 'Compte protégé' : 'Protected Account'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contextual Guarantee Callout below main card */}
        <div className="mt-7 flex items-center justify-center gap-3 text-text-secondary max-w-md px-2">
          <div className="w-8 h-8 rounded-full bg-secondary-fixed flex items-center justify-center text-on-secondary-fixed-variant shrink-0">
            <span className="material-symbols-outlined text-[18px]">shield</span>
          </div>
          <span className="text-sm text-start">
            {lang === 'ar' ? (
              <>
                منصة <strong>اقضيلي</strong> تضمن لك تجربة موثوقة وشفافة مع حرفيين معتمدين في جميع أنحاء الجزائر.
              </>
            ) : lang === 'fr' ? (
              <>
                <strong>Eqdili</strong> garantit une mise en relation fiable et transparente avec des artisans vérifiés.
              </>
            ) : (
              <>
                <strong>Eqdili</strong> guarantees a trusted, transparent connection with verified artisans across Algeria.
              </>
            )}
          </span>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-forest-dark/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-canvas rounded-2xl max-w-md w-full p-6 elevation-3 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-primary">
                {lang === 'ar'
                  ? 'استعادة كلمة المرور'
                  : lang === 'fr'
                  ? 'Réinitialiser le mot de passe'
                  : 'Reset Password'}
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-surface-subtle flex items-center justify-center text-text-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {forgotSuccess ? (
              <div className="p-4 rounded-xl bg-surface-tint-teal text-secondary text-sm font-medium text-center space-y-2">
                <span className="material-symbols-outlined text-[32px]">mark_email_read</span>
                <p>
                  {lang === 'ar'
                    ? 'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.'
                    : 'Un lien de réinitialisation a été envoyé à votre adresse e-mail.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <p className="text-xs text-text-secondary">
                  {lang === 'ar'
                    ? 'أدخل بريدك الإلكتروني المسجل وسنرسل لك رابط تعيين كلمة مرور جديدة.'
                    : lang === 'fr'
                    ? 'Entrez votre e-mail pour recevoir un lien de réinitialisation.'
                    : 'Enter your registered email and we will send a password reset link.'}
                </p>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full min-h-[46px] px-4 rounded-lg border border-border-strong bg-surface-subtle text-sm outline-none focus:border-primary-container ltr-override"
                />
                {forgotError && <p className="text-xs font-semibold text-error">{forgotError}</p>}
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full min-h-[46px] rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {forgotLoading
                    ? t.loading
                    : lang === 'ar'
                    ? 'إرسال الرابط'
                    : lang === 'fr'
                    ? 'Envoyer le lien'
                    : 'Send Reset Link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
