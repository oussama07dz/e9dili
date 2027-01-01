'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatOtpErrorMessage,
} from '@/lib/translations';
import {
  resetPassword,
  resetPasswordWithOtp,
  requestPasswordReset,
} from '@/lib/api';
import {
  getErrorCode,
  getErrorMessage,
  getErrorRemainingAttempts,
  getErrorRetryAfterSeconds,
} from '@/lib/types';
import OtpCodeInput from '@/components/OtpCodeInput';

function ResetPasswordContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const token = searchParams.get('token') || '';
  const isLegacyTokenMode = Boolean(token);
  const queryEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(queryEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [resendInfo, setResendInfo] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleRequestNewCode = async () => {
    if (resending || cooldownSeconds > 0) return;
    setError(null);
    setResendInfo(null);

    if (!email.trim() || !email.includes('@')) {
      setError(t.forgotPasswordInvalidEmail);
      return;
    }

    setResending(true);
    try {
      await requestPasswordReset(email.trim());
      setCode('');
      setResendInfo(t.resetPasswordNewCodeSent);
      setCooldownSeconds(60);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t.forgotPasswordError));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setResendInfo(null);

    if (isLegacyTokenMode) {
      if (!token) {
        setError(t.resetPasswordMissingToken);
        return;
      }
    } else {
      if (!email.trim() || !email.includes('@')) {
        setError(t.forgotPasswordInvalidEmail);
        return;
      }
      if (code.replace(/\D/g, '').length !== 6) {
        setError(t.otpRequiredError);
        return;
      }
    }

    if (newPassword.length < 8) {
      setError(t.resetPasswordMinLength);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(t.resetPasswordMismatch);
      return;
    }

    setLoading(true);
    try {
      if (isLegacyTokenMode) {
        await resetPassword(token, newPassword);
      } else {
        await resetPasswordWithOtp(email.trim(), code.replace(/\D/g, ''), newPassword);
      }
      setSuccess(true);
      redirectTimerRef.current = setTimeout(() => {
        router.push(`/${lang}/auth/login`);
      }, 2200);
    } catch (err: unknown) {
      const errCode = getErrorCode(err);
      const remaining = getErrorRemainingAttempts(err);
      const retryAfter = getErrorRetryAfterSeconds(err);
      const fallback = getErrorMessage(err, t.resetPasswordFailed);
      setErrorCode(errCode || null);
      setError(
        errCode
          ? formatOtpErrorMessage(lang, errCode, remaining, retryAfter, fallback)
          : fallback,
      );
      if (errCode === 'OTP_INVALID') {
        setCode('');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-10 sm:py-12 bg-surface-warm relative overflow-hidden">
      <div className="flex flex-col w-full items-center justify-center relative z-10">
        <div className="absolute -top-28 -end-28 w-80 h-80 rounded-full bg-secondary-fixed/25 blur-3xl pointer-events-none -z-10" />
        <div className="absolute -bottom-28 -start-28 w-80 h-80 rounded-full bg-surface-tint-teal/70 blur-3xl pointer-events-none -z-10" />

        <div className="w-full max-w-[480px] bg-surface-canvas rounded-xl border border-border-subtle/80 shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] px-6 sm:px-8 py-8 sm:py-10">
          {/* Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface-tint-teal text-primary-container mb-4 shadow-sm">
              <span
                className="material-symbols-outlined text-[26px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {success ? 'check_circle' : 'lock_reset'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-primary-container mb-2">
              {t.resetPasswordTitle}
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {isLegacyTokenMode ? t.resetPasswordLinkSubtitle : t.resetPasswordOtpSubtitle}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}

          {resendInfo && (
            <div
              role="status"
              className="mb-4 p-3 rounded-lg bg-surface-tint-teal text-secondary text-xs font-semibold flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">mark_email_read</span>
              <span>{resendInfo}</span>
            </div>
          )}

          {success ? (
            <div className="space-y-4 text-center">
              <div className="p-4 rounded-xl bg-surface-tint-teal text-secondary text-sm font-semibold flex flex-col items-center gap-2">
                <span
                  className="material-symbols-outlined text-[32px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  check_circle
                </span>
                <span>{t.resetPasswordSuccess}</span>
              </div>
              <Link
                href={`/${lang}/auth/login`}
                className="w-full min-h-[48px] py-3 px-6 rounded-lg bg-primary-container hover:bg-forest-dark text-on-primary font-semibold text-[15px] transition-all shadow-md inline-flex items-center justify-center gap-2"
              >
                <span>{t.loginBtn}</span>
                <span className="material-symbols-outlined text-[18px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {!isLegacyTokenMode && (
                <>
                  <div>
                    <label
                      htmlFor="resetEmailInput"
                      className="block text-[13px] font-medium text-text-primary mb-1.5"
                    >
                      {t.verifyEmailInputLabel}
                    </label>
                    <div className="relative flex items-center" dir="ltr">
                      <span className="absolute left-3.5 flex items-center pointer-events-none text-text-tertiary">
                        <span className="material-symbols-outlined text-[20px]">mail</span>
                      </span>
                      <input
                        id="resetEmailInput"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 ltr-override"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[13px] font-medium text-text-primary">
                        {t.verifyEmailCodeLabel}
                      </label>
                      <button
                        type="button"
                        onClick={handleRequestNewCode}
                        disabled={resending || cooldownSeconds > 0}
                        className="text-xs font-semibold text-primary-container hover:text-brand-emerald hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                      >
                        {resending
                          ? t.verifyEmailResending
                          : cooldownSeconds > 0
                          ? t.verifyEmailResendCountdown.replace('{seconds}', String(cooldownSeconds))
                          : t.resetPasswordRequestNewCode}
                      </button>
                    </div>
                    <OtpCodeInput
                      value={code}
                      onChange={(next) => {
                        setCode(next);
                        if (error) {
                          setError(null);
                          setErrorCode(null);
                        }
                      }}
                      disabled={loading}
                      hasError={Boolean(
                        errorCode &&
                          ['OTP_INVALID', 'OTP_EXPIRED', 'OTP_USED', 'OTP_LOCKED'].includes(errorCode),
                      )}
                      idPrefix="reset-otp"
                      ariaLabel={t.verifyEmailCodeAriaLabel}
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="newPasswordInput"
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                >
                  {t.resetPasswordNewLabel}
                </label>
                <div className="relative flex items-center">
                  <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                    <span className="material-symbols-outlined text-[20px]">lock</span>
                  </span>
                  <input
                    id="newPasswordInput"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] ps-11 pe-12 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={t.togglePasswordAria}
                    className="absolute end-1.5 min-w-[40px] min-h-[40px] text-text-tertiary hover:text-primary-container transition-colors flex items-center justify-center rounded-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirmNewPasswordInput"
                  className="block text-[13px] font-medium text-text-primary mb-1.5"
                >
                  {t.resetPasswordConfirmLabel}
                </label>
                <div className="relative flex items-center">
                  <span className="absolute start-3.5 flex items-center pointer-events-none text-text-tertiary">
                    <span className="material-symbols-outlined text-[20px]">lock_reset</span>
                  </span>
                  <input
                    id="confirmNewPasswordInput"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] ps-11 pe-12 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={t.togglePasswordAria}
                    className="absolute end-1.5 min-w-[40px] min-h-[40px] text-text-tertiary hover:text-primary-container transition-colors flex items-center justify-center rounded-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showConfirmPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 w-full min-h-[48px] py-3 px-6 rounded-lg bg-primary-container hover:bg-forest-dark text-on-primary font-semibold text-[15px] transition-all shadow-md hover:shadow-lg active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? t.loading : t.resetPasswordSubmit}</span>
                <span className="material-symbols-outlined text-[18px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </button>
            </form>
          )}

          {/* Footer link back to login */}
          <div className="text-center mt-6 pt-5 bg-surface-container-low -mx-6 sm:-mx-8 -mb-8 sm:-mb-10 px-6 sm:px-8 pb-6 rounded-b-xl border-t border-border-subtle/60">
            <Link
              href={`/${lang}/auth/login`}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-semibold text-primary-container hover:text-brand-emerald hover:underline transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">
                {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
              </span>
              <span>{t.verifyEmailBackToLogin}</span>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
