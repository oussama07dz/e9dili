'use client';

import React, { useState, useRef, useEffect } from 'react';
import { translations, Language } from '@/lib/translations';
import { loginUser, registerUser, requestPasswordReset, setAuthSession } from '@/lib/api';
import GoogleAuthButton from '@/components/GoogleAuthButton';
import { AuthUser, RegisterUserPayload, getErrorMessage } from '@/lib/types';
import { X, Lock, Mail, User, CheckCircle, AlertCircle } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  onSuccess?: (user: AuthUser) => void;
}

export default function AuthModal({ isOpen, onClose, lang, onSuccess }: AuthModalProps) {
  const t = translations[lang] || translations.ar;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [role, setRole] = useState<'CUSTOMER' | 'PRO'>('CUSTOMER');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'forgot') {
        const res = await requestPasswordReset(emailOrPhone.trim());
        setSuccessMsg(
          res.message ||
            (lang === 'ar'
              ? 'تم إرسال رابط استعادة كلمة المرور.'
              : lang === 'fr'
              ? 'Lien envoyé par e-mail.'
              : 'Password reset link sent to your email.'),
        );
        return;
      }

      if (mode === 'register') {
        if (password.length < 8) {
          setError(
            lang === 'ar'
              ? 'كلمة المرور يجب أن لا تقل عن 8 أحرف'
              : lang === 'fr'
              ? 'Le mot de passe doit contenir au moins 8 caractères'
              : 'Password must be at least 8 characters',
          );
          setLoading(false);
          return;
        }
        const isPhone = /^[0-9+ ]+$/.test(emailOrPhone.trim());
        const payload: RegisterUserPayload = {
          fullName: fullName.trim(),
          password,
          role,
        };
        if (isPhone) {
          payload.phoneNumber = emailOrPhone.trim();
        } else {
          payload.email = emailOrPhone.trim();
        }

        const res = await registerUser(payload);
        const token = res.accessToken || res.token;
        if (token) {
          await setAuthSession(token, res.user);
          if (onSuccess) onSuccess(res.user);
          onClose();
        }
      } else {
        const res = await loginUser({ identifier: emailOrPhone.trim(), password });
        const token = res.accessToken || res.token;
        if (token) {
          await setAuthSession(token, res.user);
          if (onSuccess) onSuccess(res.user);
          onClose();
        }
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Operation failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="auth-modal-title"
      className="p-0 rounded-3xl bg-surface-canvas shadow-[0_24px_60px_-12px_rgba(7,38,46,0.3)] max-w-md w-full border border-border-subtle backdrop:bg-forest-dark/60 text-text-primary"
    >
      <div className="p-6 md:p-8 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
          <h2 id="auth-modal-title" className="text-xl font-bold text-primary">
            {mode === 'register'
              ? t.signup
              : mode === 'forgot'
              ? lang === 'ar'
                ? 'استعادة كلمة المرور'
                : lang === 'fr'
                ? 'Mot de passe oublié'
                : 'Forgot Password'
              : t.login}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-surface-subtle text-text-secondary transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 p-3 rounded-xl bg-green-50 text-green-700 text-xs border border-green-200 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 1-Click Google OAuth Button */}
        {mode !== 'forgot' && (
          <div className="mt-5">
            <GoogleAuthButton
              lang={lang}
              mode={mode === 'register' ? 'signup' : 'continue'}
              role={role}
              onSuccess={(user) => {
                if (onSuccess) onSuccess(user);
                onClose();
              }}
              onError={(err) => setError(err)}
              onLoadingChange={(isLoading) => setLoading(isLoading)}
            />

            <div className="relative my-4 text-center">
              <hr className="border-border-subtle" />
              <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-surface-canvas px-3 text-[11px] text-text-tertiary">
                {lang === 'ar'
                  ? 'أو عبر كلمة المرور'
                  : lang === 'fr'
                  ? 'ou par identifiant'
                  : 'or with password'}
              </span>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">
                {t.fullNameLabel}
              </label>
              <div className="relative flex items-center">
                <User className="absolute left-3 rtl:right-3 rtl:left-auto w-4 h-4 text-text-tertiary" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Mohammed Benali"
                  className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
                />
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">
                {t.accountType}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('CUSTOMER')}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    role === 'CUSTOMER'
                      ? 'bg-primary-container text-white border-primary-container'
                      : 'border-border-subtle hover:bg-surface-subtle'
                  }`}
                >
                  {t.roleCustomer}
                </button>
                <button
                  type="button"
                  onClick={() => setRole('PRO')}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    role === 'PRO'
                      ? 'bg-secondary text-white border-secondary'
                      : 'border-border-subtle hover:bg-surface-subtle'
                  }`}
                >
                  {t.rolePro}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1">
              {mode === 'forgot' ? 'E-mail' : t.emailOrPhoneLabel}
            </label>
            <div className="relative flex items-center">
              <Mail className="absolute left-3 rtl:right-3 rtl:left-auto w-4 h-4 text-text-tertiary" />
              <input
                type={mode === 'forgot' ? 'email' : 'text'}
                required
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                placeholder={mode === 'forgot' ? 'votre@email.com' : '0661234567 ou email@exemple.com'}
                className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-text-secondary">
                  {t.passwordLabel}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setError(null); setMode('forgot'); }}
                    className="text-[11px] text-secondary hover:underline"
                  >
                    {lang === 'ar' ? 'نسيت كلمة المرور؟' : lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <Lock className="absolute left-3 rtl:right-3 rtl:left-auto w-4 h-4 text-text-tertiary" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-sm font-bold transition-all shadow-md disabled:opacity-50"
          >
            {loading
              ? t.loading
              : mode === 'register'
              ? t.signupBtn
              : mode === 'forgot'
              ? lang === 'ar'
                ? 'إرسال رابط التعيين'
                : lang === 'fr'
                ? 'Envoyer le lien'
                : 'Send reset link'
              : t.loginBtn}
          </button>
        </form>

        {/* Footer switch */}
        <div className="mt-6 pt-4 border-t border-border-subtle text-center text-xs text-text-secondary">
          {mode === 'forgot' ? (
            <button
              type="button"
              onClick={() => { setError(null); setMode('login'); }}
              className="font-bold text-secondary hover:underline"
            >
              {lang === 'ar' ? 'العودة لتسجيل الدخول' : lang === 'fr' ? 'Retour à la connexion' : 'Back to Sign In'}
            </button>
          ) : mode === 'login' ? (
            <>
              <span>{t.noAccount} </span>
              <button
                type="button"
                onClick={() => { setError(null); setMode('register'); }}
                className="font-bold text-secondary hover:underline"
              >
                {t.signup}
              </button>
            </>
          ) : (
            <>
              <span>{t.haveAccount} </span>
              <button
                type="button"
                onClick={() => { setError(null); setMode('login'); }}
                className="font-bold text-secondary hover:underline"
              >
                {t.login}
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
