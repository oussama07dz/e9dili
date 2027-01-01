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
  verifyEmailOtp,
  resendVerificationOtp,
  setAuthSession,
  resolveSafeRoleRedirect,
} from '@/lib/api';
import {
  getErrorCode,
  getErrorMessage,
  getErrorRemainingAttempts,
  getErrorRetryAfterSeconds,
  getErrorStatus,
} from '@/lib/types';
import { useStoredUser } from '@/hooks/useStoredUser';
import OtpCodeInput from '@/components/OtpCodeInput';

function VerifyEmailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const storedUser = useStoredUser(false);
  const queryEmail = searchParams.get('email') || '';
  const initialSentFailed = searchParams.get('sent') === '0';

  const [emailInput, setEmailInput] = useState(queryEmail);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [hideSendWarning, setHideSendWarning] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [verifiedState, setVerifiedState] = useState<'none' | 'verified' | 'already'>('none');

  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveEmail = (emailInput.trim() || storedUser?.email || '').trim();
  const hasStoredToken =
    typeof window !== 'undefined' && Boolean(localStorage.getItem('eqdili_token'));
  const isStoredUserAlreadyVerified = Boolean(
    storedUser &&
      storedUser.email &&
      effectiveEmail &&
      storedUser.email.toLowerCase() === effectiveEmail.toLowerCase() &&
      (storedUser.emailVerified || storedUser.emailVerifiedAt),
  );

  const continueTarget =
    hasStoredToken && storedUser?.role
      ? resolveSafeRoleRedirect(lang, storedUser.role)
      : `/${lang}/auth/login`;

  const skipTarget =
    hasStoredToken && storedUser?.role
      ? resolveSafeRoleRedirect(lang, storedUser.role)
      : `/${lang}`;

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

  const handleVerify = async (e?: React.FormEvent, codeOverride?: string) => {
    if (e) e.preventDefault();
    if (submitting || verifiedState !== 'none') return;

    setError(null);
    setResendSuccess(null);

    const trimmedCode = (codeOverride ?? code).replace(/\D/g, '');
    if (!effectiveEmail || !effectiveEmail.includes('@')) {
      setError(t.forgotPasswordInvalidEmail);
      return;
    }
    if (trimmedCode.length !== 6) {
      setError(t.otpRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('eqdili_token') || undefined : undefined;
      const res = await verifyEmailOtp(trimmedCode, effectiveEmail, token);

      let nextTarget = continueTarget;
      if (res.user && token) {
        await setAuthSession(token, res.user);
        nextTarget = resolveSafeRoleRedirect(lang, res.user.role);
      }

      setVerifiedState(res.alreadyVerified ? 'already' : 'verified');
      redirectTimerRef.current = setTimeout(() => {
        router.push(nextTarget);
      }, 1800);
    } catch (err: unknown) {
      const errCode = getErrorCode(err);
      const remaining = getErrorRemainingAttempts(err);
      const retryAfter = getErrorRetryAfterSeconds(err);
      const fallback = getErrorMessage(err, t.otpGenericError);
      setError(formatOtpErrorMessage(lang, errCode, remaining, retryAfter, fallback));
      if (errCode === 'OTP_INVALID') {
        setCode('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldownSeconds > 0) return;

    setError(null);
    setResendError(null);
    setResendSuccess(null);

    if (!effectiveEmail || !effectiveEmail.includes('@')) {
      setResendError(t.forgotPasswordInvalidEmail);
      return;
    }

    setResending(true);
    try {
      const token =
        typeof window !== 'undefined' ? localStorage.getItem('eqdili_token') || undefined : undefined;
      const res = await resendVerificationOtp(effectiveEmail, token);
      if (res.alreadyVerified) {
        setVerifiedState('already');
        return;
      }
      if (res.verificationEmailSent === false) {
        setResendError(t.verifyEmailResendFailed);
        setCooldownSeconds(Math.max(15, Math.ceil(res.retryAfterSeconds ?? 30)));
        return;
      }
      setHideSendWarning(true);
      setCode('');
      setResendSuccess(t.verifyEmailResendSuccess);
      setCooldownSeconds(Math.max(1, Math.ceil(res.retryAfterSeconds ?? 60)));
    } catch (err: unknown) {
      const errCode = getErrorCode(err);
      const retryAfter = getErrorRetryAfterSeconds(err);
      const status = getErrorStatus(err);
      const fallback = getErrorMessage(err, t.verifyEmailResendFailed);
      setResendError(formatOtpErrorMessage(lang, errCode, undefined, retryAfter, fallback));
      if (status === 429 && typeof retryAfter === 'number' && retryAfter > 0) {
        setCooldownSeconds(Math.ceil(retryAfter));
      }
    } finally {
      setResending(false);
    }
  };

  const showAlreadyVerified =
    verifiedState === 'already' || (verifiedState === 'none' && isStoredUserAlreadyVerified);
  const showSuccess = verifiedState === 'verified';

  return (
    <main className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-10 sm:py-12 bg-surface-warm relative overflow-hidden">
      <div className="flex flex-col w-full items-center justify-center relative z-10">
        <div className="absolute -top-28 -end-28 w-80 h-80 rounded-full bg-secondary-fixed/25 blur-3xl pointer-events-none -z-10" />
        <div className="absolute -bottom-28 -start-28 w-80 h-80 rounded-full bg-surface-tint-teal/70 blur-3xl pointer-events-none -z-10" />

        <div className="w-full max-w-[480px] bg-surface-canvas rounded-xl border border-border-subtle/80 shadow-[0_12px_32px_-4px_rgba(11,59,72,0.08),0_4px_12px_-2px_rgba(0,0,0,0.04)] px-6 sm:px-8 py-8 sm:py-10">
          {/* Header */}
          <div className="text-center mb-6">
            <div
              className={`inline-flex items-center justify-center w-12 h-12 rounded-full mb-4 shadow-sm ${
                showSuccess || showAlreadyVerified
                  ? 'bg-secondary-container text-secondary'
                  : 'bg-surface-tint-teal text-primary-container'
              }`}
            >
              <span
                className="material-symbols-outlined text-[26px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {showSuccess || showAlreadyVerified ? 'mark_email_read' : 'mail_lock'}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-primary-container mb-2">
              {showAlreadyVerified
                ? t.verifyEmailAlreadyTitle
                : showSuccess
                ? t.verifyEmailSuccessTitle
                : t.verifyEmailTitle}
            </h1>
            <p className="text-sm text-text-secondary leading-relaxed">
              {showAlreadyVerified
                ? t.verifyEmailAlreadyDesc
                : showSuccess
                ? t.verifyEmailSuccessDesc
                : effectiveEmail
                ? t.verifyEmailSubtitle
                : t.verifyEmailMissingEmail}
            </p>
          </div>

          {showSuccess || showAlreadyVerified ? (
            <div className="space-y-5 text-center">
              <div className="p-4 rounded-xl bg-surface-tint-teal text-secondary text-sm font-semibold flex flex-col items-center gap-2">
                <span
                  className="material-symbols-outlined text-[32px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  check_circle
                </span>
                <span>{showAlreadyVerified ? t.verifyEmailAlreadyDesc : t.verifyEmailSuccessDesc}</span>
              </div>

              <Link
                href={continueTarget}
                className="w-full min-h-[48px] py-3 px-6 rounded-lg bg-primary-container hover:bg-forest-dark text-on-primary font-semibold text-[15px] transition-all shadow-md inline-flex items-center justify-center gap-2"
              >
                <span>{t.verifyEmailContinueBtn}</span>
                <span className="material-symbols-outlined text-[18px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Target email pill or input */}
              {effectiveEmail && !(!queryEmail && !storedUser?.email) ? (
                <div className="p-3 rounded-lg bg-surface-subtle border border-border-subtle flex items-center justify-center gap-2 text-xs sm:text-sm text-text-secondary flex-wrap">
                  <span>{t.verifyEmailTargetLabel}</span>
                  <span className="font-bold text-primary ltr-override" dir="ltr">
                    {effectiveEmail}
                  </span>
                </div>
              ) : null}

              {/* Warning if initial verification email failed to send */}
              {initialSentFailed && !hideSendWarning && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-amber-bg/70 border border-amber-star/40 text-on-tertiary-fixed text-xs font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">warning</span>
                  <span>{t.verifyEmailSendFailedWarning}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
                  <span>{error}</span>
                </div>
              )}

              {resendError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
                  <span>{resendError}</span>
                </div>
              )}

              {resendSuccess && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-surface-tint-teal text-secondary text-xs font-semibold flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">check_circle</span>
                  <span>{resendSuccess}</span>
                </div>
              )}

              <form onSubmit={handleVerify} className="space-y-5" noValidate>
                {!queryEmail && !storedUser?.email && (
                  <div>
                    <label
                      htmlFor="verifyEmailInput"
                      className="block text-[13px] font-medium text-text-primary mb-1.5"
                    >
                      {t.verifyEmailInputLabel}
                    </label>
                    <div className="relative flex items-center" dir="ltr">
                      <span className="absolute left-3.5 flex items-center pointer-events-none text-text-tertiary">
                        <span className="material-symbols-outlined text-[20px]">mail</span>
                      </span>
                      <input
                        id="verifyEmailInput"
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-lg border border-border-subtle bg-surface-subtle focus:bg-surface-canvas text-on-surface text-sm placeholder:text-text-tertiary outline-none transition-all focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 ltr-override"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <label className="block text-[13px] font-medium text-text-primary text-center">
                    {t.verifyEmailCodeLabel}
                  </label>
                  <OtpCodeInput
                    value={code}
                    onChange={(next) => {
                      setCode(next);
                      if (error) setError(null);
                    }}
                    disabled={submitting}
                    hasError={Boolean(error)}
                    idPrefix="verify-otp"
                    ariaLabel={t.verifyEmailCodeAriaLabel}
                    autoFocus={Boolean(effectiveEmail)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || code.replace(/\D/g, '').length !== 6}
                  className="w-full min-h-[48px] py-3 px-6 rounded-lg bg-primary-container hover:bg-forest-dark text-on-primary font-semibold text-[15px] transition-all shadow-md hover:shadow-lg active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-55 cursor-pointer"
                >
                  <span>{submitting ? t.verifyEmailVerifying : t.verifyEmailSubmit}</span>
                  <span className="material-symbols-outlined text-[18px]">
                    {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                  </span>
                </button>
              </form>

              {/* Resend + Help */}
              <div className="pt-2 flex flex-col items-center gap-2.5 text-center">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending || cooldownSeconds > 0}
                  className="min-h-[40px] px-4 rounded-lg text-sm font-semibold text-primary-container hover:text-brand-emerald hover:bg-surface-subtle transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[18px]">refresh</span>
                  <span>
                    {resending
                      ? t.verifyEmailResending
                      : cooldownSeconds > 0
                      ? t.verifyEmailResendCountdown.replace('{seconds}', String(cooldownSeconds))
                      : t.verifyEmailResendBtn}
                  </span>
                </button>
                <p className="text-xs text-text-tertiary leading-relaxed">
                  {t.verifyEmailCheckSpam}
                </p>
              </div>
            </div>
          )}

          {/* Skip / Verify Later Footer */}
          {!showSuccess && !showAlreadyVerified && (
            <div className="text-center mt-6 pt-5 bg-surface-container-low -mx-6 sm:-mx-8 -mb-8 sm:-mb-10 px-6 sm:px-8 pb-6 rounded-b-xl border-t border-border-subtle/60 flex items-center justify-center gap-4 flex-wrap">
              <Link
                href={skipTarget}
                className="inline-flex items-center min-h-[40px] text-xs sm:text-sm font-semibold text-text-secondary hover:text-primary transition-colors"
              >
                {t.verifyEmailSkipLater}
              </Link>
              {!hasStoredToken && (
                <>
                  <span className="w-1 h-1 rounded-full bg-border-strong" />
                  <Link
                    href={`/${lang}/auth/login`}
                    className="inline-flex items-center min-h-[40px] text-xs sm:text-sm font-semibold text-primary-container hover:underline transition-colors"
                  >
                    {t.verifyEmailBackToLogin}
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
