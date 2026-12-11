'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import { loginUser, requestPasswordReset, setAuthSession } from '@/lib/api';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import {
  Lock,
  Mail,
  Phone,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Building2,
  User,
  Wrench,
  HelpCircle,
} from 'lucide-react';

function LoginContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  const isRtl = isRtlLang(lang);
  const initialRole = searchParams.get('role') === 'pro' ? 'PRO' : 'CUSTOMER';
  const [role, setRole] = useState<'CUSTOMER' | 'PRO'>(initialRole);
  const redirectUrl = searchParams.get('redirect') || (role === 'PRO' ? `/${lang}/pro` : `/${lang}`);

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
          ? 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف وكلمة المرور'
          : lang === 'fr'
          ? 'Veuillez renseigner votre identifiant et votre mot de passe'
          : 'Please enter your email or phone number and password',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await loginUser({ identifier: identifier.trim(), password });
      const token = res.accessToken || res.token;
      if (token) {
        setAuthSession(token, res.user);
        
        const explicitRedirect = searchParams.get('redirect');
        if (explicitRedirect) {
          router.push(explicitRedirect);
        } else if (res.user?.role === 'PRO') {
          router.push(`/${lang}/pro`);
        } else if (res.user?.role === 'ADMIN') {
          router.push(`/${lang}/admin`);
        } else {
          router.push(`/${lang}`);
        }
      } else {
        throw new Error(lang === 'ar' ? 'فشل تسجيل الدخول' : lang === 'fr' ? 'Échec de connexion' : 'Login failed');
      }
    } catch (err: any) {
      setError(err.message || (lang === 'ar' ? 'بيانات الدخول غير صحيحة' : lang === 'fr' ? 'Identifiants invalides' : 'Invalid credentials'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotEmail || !forgotEmail.includes('@')) {
      setForgotError(lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح' : lang === 'fr' ? 'Veuillez saisir un e-mail valide' : 'Please enter a valid email address');
      return;
    }
    setForgotLoading(true);
    try {
      await requestPasswordReset(forgotEmail.trim());
      setForgotSuccess(true);
    } catch (err: any) {
      setForgotError(err.message || (lang === 'ar' ? 'خطأ في إرسال الرابط' : lang === 'fr' ? 'Erreur lors de l’envoi' : 'Error sending reset link'));
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col justify-center items-center px-4 py-10 bg-background">
      <div className="w-full max-w-[500px] mx-auto">
        {/* Header Branding */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary-container/40 text-brand-emerald mb-3">
            <ShieldCheck className="w-4 h-4 text-brand-emerald" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              {lang === 'ar' ? 'بوابة الدخول الموحدة' : lang === 'fr' ? 'Portail d’authentification' : 'Unified Login Portal'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
            {lang === 'ar' ? 'تسجيل الدخول إلى حسابك' : lang === 'fr' ? 'Connectez-vous à votre compte' : 'Log in to your account'}
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            {lang === 'ar'
              ? 'مرحباً بك مجدداً في اقضيلي — منصة الخدمات المنزلية في الجزائر'
              : lang === 'fr'
              ? 'Bienvenue sur Eqdili — La plateforme des services à domicile en Algérie'
              : 'Welcome back to Eqdili — Home repairs marketplace in Algeria'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-surface-canvas rounded-2xl border border-border-subtle shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] p-6 sm:p-8">
          {/* Client vs Pro Switcher Tabs */}
          <div className="grid grid-cols-2 p-1 bg-surface-container-low rounded-xl mb-6 gap-1">
            <button
              type="button"
              onClick={() => setRole('CUSTOMER')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                role === 'CUSTOMER'
                  ? 'bg-surface-canvas text-primary shadow-xs'
                  : 'text-text-secondary hover:text-primary'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'زبون (Client)' : lang === 'fr' ? 'Espace Client' : 'Customer'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRole('PRO')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                role === 'PRO'
                  ? 'bg-surface-canvas text-secondary shadow-xs'
                  : 'text-text-secondary hover:text-primary'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حرفي (Artisan Pro)' : lang === 'fr' ? 'Espace Pro' : 'Artisan Pro'}</span>
            </button>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* 1-Click Google Sign In */}
          <GoogleAuthButton
            lang={lang}
            mode="continue"
            role={role}
            redirectUrl={redirectUrl}
            onError={(err) => setError(err)}
            onLoadingChange={(isLoading) => setLoading(isLoading)}
          />

          {/* Divider */}
          <div className="relative my-6 text-center">
            <hr className="border-border-subtle" />
            <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-surface-canvas px-3 text-xs text-text-tertiary">
              {lang === 'ar' ? 'أو بالبريد / رقم الهاتف' : lang === 'fr' ? 'ou avec e-mail / téléphone' : 'or with email / phone'}
            </span>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1.5">
                {lang === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف' : lang === 'fr' ? 'E-mail ou numéro de téléphone' : 'Email or phone number'}
              </label>
              <div className="relative">
                <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                  {identifier.includes('@') ? (
                    <Mail className="w-4 h-4" />
                  ) : (
                    <Phone className="w-4 h-4" />
                  )}
                </span>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    role === 'PRO'
                      ? (lang === 'ar' ? 'رقم هاتف الحرفي أو البريد الإلكتروني' : lang === 'fr' ? 'Numéro de mobile pro ou e-mail' : 'Pro mobile number or email')
                      : (lang === 'ar'
                          ? 'مثال: 0555123456 أو ahmed@gmail.com'
                          : lang === 'fr'
                          ? 'ex: 0555123456 ou ahmed@gmail.com'
                          : 'e.g. 0555123456 or ahmed@gmail.com')
                  }
                  className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 text-sm text-text-primary placeholder:text-text-tertiary outline-none transition-all duration-150 border border-transparent focus:border-primary-container focus:ring-2 focus:ring-primary-container/10"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-text-primary">
                  {t.passwordLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs font-medium text-brand-emerald hover:underline"
                >
                  {lang === 'ar' ? 'نسيت كلمة المرور؟' : lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
                </button>
              </div>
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

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-primary-container focus:ring-0 accent-primary-container"
                />
                <span className="text-xs text-text-secondary">
                  {lang === 'ar' ? 'تذكر تسجيل دخولي' : lang === 'fr' ? 'Se souvenir de moi' : 'Remember me'}
                </span>
              </label>
            </div>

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
                    <span>
                      {role === 'PRO'
                        ? (lang === 'ar' ? 'دخول فضاء الحرفي' : lang === 'fr' ? 'Connexion Espace Pro' : 'Log in to Pro Portal')
                        : t.loginBtn}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Trust Badges */}
          <div className="mt-6 pt-5 border-t border-border-subtle flex items-center justify-around text-[11px] text-text-tertiary">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-secondary" />
              <span>{lang === 'ar' ? 'تشفير آمن 256-Bit SSL' : lang === 'fr' ? 'Cryptage SSL 256-Bit' : '256-Bit SSL Encryption'}</span>
            </div>
            <div className="h-3 w-px bg-border-subtle" />
            <div className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-secondary" />
              <span>{lang === 'ar' ? 'بيانات مشفرة ومحمية' : lang === 'fr' ? 'Données sécurisées' : 'Secure and Protected Data'}</span>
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
                  {lang === 'ar' ? 'ليس لديك حساب زبون بعد؟' : lang === 'fr' ? 'Nouveau client ?' : 'New customer?'}
                </p>
                <p className="text-[11px] text-text-tertiary">
                  {lang === 'ar' ? 'انشر طلباتك وتلقى عروض الأسعار مجاناً' : lang === 'fr' ? 'Demandez vos réparations gratuitement' : 'Post requests and receive free quotes'}
                </p>
              </div>
            </div>
            <Link
              href={`/${lang}/auth/register`}
              className="px-4 py-2 rounded-lg bg-surface-container-low hover:bg-surface-subtle font-semibold text-brand-emerald hover:text-primary transition-colors text-xs shrink-0"
            >
              {lang === 'ar' ? 'إنشاء حساب زبون ←' : lang === 'fr' ? 'Créer un compte client →' : 'Create customer account →'}
            </Link>
          </div>

          <div className="p-4 rounded-xl bg-surface-tint-teal/60 border border-secondary/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-text-secondary">
              <div className="w-7 h-7 rounded-lg bg-secondary-container text-brand-emerald flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="text-start">
                <p className="font-semibold text-primary">
                  {lang === 'ar' ? 'أنت حرفي أو شركة خدمات؟' : lang === 'fr' ? 'Vous êtes artisan ou entreprise ?' : 'Are you an artisan or service company?'}
                </p>
                <p className="text-[11px] text-text-secondary">
                  {lang === 'ar' ? 'انضم إلينا واستقبل زبائن جدد في ولايتك' : lang === 'fr' ? 'Recevez des chantiers qualifiés dans votre wilaya' : 'Join us and receive qualified leads in your province'}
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

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-border-subtle animate-in fade-in zoom-in-95">
            <h3 className="text-lg font-bold text-primary mb-2">
              {lang === 'ar' ? 'استعادة كلمة المرور' : lang === 'fr' ? 'Réinitialiser votre mot de passe' : 'Reset your password'}
            </h3>
            <p className="text-xs text-text-secondary mb-4">
              {lang === 'ar'
                ? 'أدخل بريدك الإلكتروني المسجل لنرسل لك رابط تعيين كلمة المرور الجديدة.'
                : lang === 'fr'
                ? 'Saisissez votre adresse e-mail pour recevoir les instructions de réinitialisation.'
                : 'Enter your registered email to receive reset instructions.'}
            </p>

            {forgotSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'تم إرسال رابط الاستعادة إلى بريدك بنجاح'
                    : lang === 'fr'
                    ? 'Un lien de réinitialisation vous a été envoyé par e-mail'
                    : 'A reset link has been sent to your email'}
                </span>
              </div>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                {forgotError && (
                  <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200">
                    {forgotError}
                  </p>
                )}
                <div>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full bg-surface-subtle focus:bg-surface-canvas rounded-xl px-4 py-3 text-xs outline-none border border-border-subtle focus:border-primary-container"
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen(false);
                      setForgotSuccess(false);
                      setForgotError(null);
                    }}
                    className="px-3 py-2 rounded-lg text-xs font-semibold text-text-secondary hover:bg-surface-subtle cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-primary-container text-white hover:bg-brand-emerald disabled:opacity-50 cursor-pointer"
                  >
                    {forgotLoading
                      ? (lang === 'ar' ? 'جاري الإرسال...' : lang === 'fr' ? 'Envoi...' : 'Sending...')
                      : (lang === 'ar' ? 'إرسال الرابط' : lang === 'fr' ? 'Envoyer' : 'Send Link')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
