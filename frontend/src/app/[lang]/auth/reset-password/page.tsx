'use client';

import React, { useState, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Language, resolveLanguage } from '@/lib/translations';
import { resetPassword } from '@/lib/api';
import { getErrorMessage } from '@/lib/types';
import { Lock, CheckCircle, AlertCircle } from 'lucide-react';

function ResetPasswordContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const token = searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError(
        lang === 'ar'
          ? 'رمز الاستعادة مفقود أو غير صالح'
          : lang === 'fr'
          ? 'Token de réinitialisation manquant'
          : 'Password reset token is missing or invalid'
      );
      return;
    }

    if (newPassword.length < 8) {
      setError(
        lang === 'ar'
          ? 'كلمة المرور يجب أن لا تقل عن 8 أحرف'
          : lang === 'fr'
          ? 'Le mot de passe doit contenir au moins 8 caractères'
          : 'Password must be at least 8 characters'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(
        lang === 'ar'
          ? 'كلمتا المرور غير متطابقتين'
          : lang === 'fr'
          ? 'Les mots de passe ne correspondent pas'
          : 'Passwords do not match'
      );
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setSuccess(true);
      setTimeout(() => {
        router.push(`/${lang}`);
      }, 2500);
    } catch (err: unknown) {
      setError(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'فشل إعادة تعيين كلمة المرور'
            : lang === 'fr'
            ? 'Échec de la réinitialisation'
            : 'Password reset failed',
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-20">
      <div className="p-8 rounded-3xl bg-white border border-border-subtle shadow-md">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-surface-tint-teal text-secondary flex items-center justify-center mx-auto mb-3">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black text-primary">
            {lang === 'ar' ? 'تعيين كلمة مرور جديدة' : lang === 'fr' ? 'Nouveau Mot de Passe' : 'Set New Password'}
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            {lang === 'ar'
              ? 'أدخل كلمة المرور الجديدة لحسابك'
              : lang === 'fr'
              ? 'Choisissez un mot de passe sécurisé pour votre compte.'
              : 'Choose a secure new password for your account.'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="p-4 rounded-2xl bg-green-50 text-green-700 text-xs text-center border border-green-200 flex flex-col items-center gap-2">
            <CheckCircle className="w-6 h-6 text-green-600" />
            <span className="font-bold">
              {lang === 'ar'
                ? 'تم تحديث كلمة المرور بنجاح! جاري تحويلك...'
                : lang === 'fr'
                ? 'Mot de passe mis à jour avec succès ! Redirection...'
                : 'Password updated successfully! Redirecting...'}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'كلمة المرور الجديدة' : lang === 'fr' ? 'Nouveau mot de passe' : 'New Password'}
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                {lang === 'ar' ? 'تأكيد كلمة المرور' : lang === 'fr' ? 'Confirmer le mot de passe' : 'Confirm Password'}
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 mt-2 cursor-pointer"
            >
              {loading ? '...' : lang === 'ar' ? 'تأكيد التغيير' : lang === 'fr' ? 'Valider le mot de passe' : 'Confirm Password Change'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
