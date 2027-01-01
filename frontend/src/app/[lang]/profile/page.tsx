'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  isRtlLang,
  formatServiceName,
  formatCommuneName,
  formatStatus,
  formatUrgency,
} from '@/lib/translations';
import {
  fetchCurrentUser,
  fetchCustomerRequests,
  updateUserProfile,
  changePassword,
  uploadFile,
  getFileUrl,
  setAuthSession,
  clearAuthSession,
} from '@/lib/api';
import { AuthUser, ServiceRequestItem, getErrorMessage } from '@/lib/types';
import MobileBottomNav from '@/components/MobileBottomNav';
import RoleGuard from '@/components/RoleGuard';
import EmailVerificationBanner from '@/components/EmailVerificationBanner';

function ProfileContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const notice = searchParams?.get('notice');

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [requests, setRequests] = useState<ServiceRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Accordion panels inside Account section
  const [openSection, setOpenSection] = useState<'none' | 'info' | 'lang' | 'security'>('none');

  // Personal Info form
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [languagePref, setLanguagePref] = useState<Language>(lang);
  const [infoSubmitting, setInfoSubmitting] = useState(false);
  const [infoSuccess, setInfoSuccess] = useState<string | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);

  // Change Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSubmitting, setPwdSubmitting] = useState(false);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Avatar Upload
  const [avatarUploading, setAvatarUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    if (!savedToken) {
      clearAuthSession();
      router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/profile`)}`);
      return;
    }

    fetchCurrentUser(savedToken)
      .then(async (userData) => {
        if (!userData) {
          throw new Error('Unauthorized');
        }
        setToken(savedToken);
        setUser(userData);
        setFullName(userData.fullName || '');
        setPhoneNumber(userData.phoneNumber || '');
        setLanguagePref(resolveLanguage(userData.languagePref || lang));
        setAuthSession(savedToken, userData, true);

        if (userData.role === 'CUSTOMER' || userData.role === 'ADMIN') {
          const reqsData = await fetchCustomerRequests(savedToken).catch(() => []);
          if (Array.isArray(reqsData)) {
            setRequests(reqsData);
          }
        }
      })
      .catch(() => {
        clearAuthSession();
        router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/profile`)}`);
      })
      .finally(() => setLoading(false));
  }, [lang, router]);

  const handleUpdateInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setInfoSuccess(null);
    setInfoError(null);
    setInfoSubmitting(true);

    try {
      const updated = await updateUserProfile(
        {
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim() || undefined,
          languagePref,
        },
        token
      );
      const merged = { ...(user || {}), ...updated };
      setUser(merged);
      setAuthSession(token, merged);
      setInfoSuccess(t.profileUpdated);
      if (languagePref !== lang) {
        router.push(`/${languagePref}/profile`);
      }
    } catch (err: unknown) {
      setInfoError(getErrorMessage(err, 'Error updating profile'));
    } finally {
      setInfoSubmitting(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setAvatarUploading(true);
    try {
      const res = await uploadFile(file, 'image');
      const updated = await updateUserProfile({ avatarUrl: res.url }, token);
      const merged = { ...(user || {}), ...updated, avatarUrl: res.url };
      setUser(merged);
      setAuthSession(token, merged);
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Avatar upload failed'));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPwdSuccess(null);
    setPwdError(null);

    if (newPassword.length < 8) {
      setPwdError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل'
          : lang === 'fr'
          ? 'Le nouveau mot de passe doit contenir au moins 8 caractères'
          : 'New password must be at least 8 characters'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError(lang === 'ar' ? 'كلمتا المرور غير متطابقتين' : 'Passwords do not match');
      return;
    }

    setPwdSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword }, token);
      setPwdSuccess(t.passwordUpdated);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setPwdError(getErrorMessage(err, 'Failed to change password'));
    } finally {
      setPwdSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await clearAuthSession();
    router.push(`/${lang}`);
  };

  if (loading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const firstName = (user.fullName || '').split(' ')[0] || t.roleCustomer;
  const openRequests = requests.filter((r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED');
  const completedRequests = requests.filter((r) => r.status === 'COMPLETED' || r.status === 'CANCELLED');
  const maskedPhone = user.phoneNumber
    ? user.phoneNumber.replace(/(\+213\d{2})\d+(\d{2})/, '$1 ** ** $2')
    : '';

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-28 md:pb-14">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Notice Banner when redirected from Pro-only route */}
        {notice === 'pro_only' && (
          <div className="bg-amber-bg/70 border border-amber-star/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-on-tertiary-fixed-variant text-[20px] shrink-0 mt-0.5">
                info
              </span>
              <p className="text-xs sm:text-sm text-on-tertiary-fixed font-medium">
                {lang === 'ar'
                  ? 'لوحة الحرفيين مخصصة للحرفيين المسجلين. يمكنك التسجيل كحرفي للوصول لطلبات الزبائن.'
                  : 'L’espace Pro est réservé aux artisans vérifiés.'}
              </p>
            </div>
            <Link
              href={`/${lang}/auth/register/pro`}
              className="min-h-[38px] px-4 rounded-lg bg-primary-container text-on-primary text-xs font-semibold inline-flex items-center justify-center whitespace-nowrap"
            >
              {t.joinPro}
            </Link>
          </div>
        )}

        {/* 1. Welcome & Primary Action (Stitch 16) */}
        <section className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-primary">
              {lang === 'ar' ? `مرحباً، ${firstName}` : lang === 'fr' ? `Bonjour, ${firstName}` : `Hi, ${firstName}`}
            </h1>
            <p className="text-sm text-text-secondary mt-0.5">
              {user.role === 'CUSTOMER'
                ? lang === 'ar'
                  ? 'تابع طلباتك أو أضف طلباً جديداً'
                  : lang === 'fr'
                  ? 'Suivez vos demandes ou ajoutez-en une nouvelle'
                  : 'Track your requests or post a new one'
                : user.role === 'PRO'
                ? lang === 'ar'
                  ? 'إدارة إعدادات حسابك المهني والأمان'
                  : lang === 'fr'
                  ? 'Gérez vos paramètres professionnels et votre sécurité'
                  : 'Manage your artisan account settings and security'
                : lang === 'ar'
                ? 'إدارة إعدادات حساب المشرف'
                : lang === 'fr'
                ? 'Gérez les paramètres de votre compte administrateur'
                : 'Manage your administrator account settings'}
            </p>
          </div>
          {user.role === 'CUSTOMER' ? (
            <Link
              href={`/${lang}/request`}
              className="min-h-[44px] bg-primary-container text-on-primary hover:bg-brand-emerald px-4 py-2 rounded-lg font-semibold text-sm shadow-sm transition-all active:scale-95 whitespace-nowrap flex items-center gap-1"
            >
              <span>+ {lang === 'ar' ? 'طلب خدمة' : t.postNewRequest}</span>
            </Link>
          ) : user.role === 'PRO' ? (
            <Link
              href={`/${lang}/pro`}
              className="min-h-[44px] bg-primary-container text-on-primary hover:bg-brand-emerald px-4 py-2 rounded-lg font-semibold text-sm shadow-sm transition-all active:scale-95 whitespace-nowrap flex items-center gap-1"
            >
              <span>{t.proPortal}</span>
            </Link>
          ) : (
            <Link
              href={`/${lang}/admin`}
              className="min-h-[44px] bg-primary-container text-on-primary hover:bg-brand-emerald px-4 py-2 rounded-lg font-semibold text-sm shadow-sm transition-all active:scale-95 whitespace-nowrap flex items-center gap-1"
            >
              <span>{t.adminPanel}</span>
            </Link>
          )}
        </section>

        {/* Unverified Email Banner (hidden for phone-only or verified users) */}
        <EmailVerificationBanner lang={lang} user={user} />

        {/* 2. Privacy / Role Notice */}
        {user.role === 'CUSTOMER' ? (
          <section className="bg-surface-tint-teal rounded-xl px-4 py-3 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-secondary text-[20px] mt-0.5 shrink-0">
              shield_lock
            </span>
            <p className="text-xs sm:text-sm text-on-secondary-fixed-variant leading-relaxed">
              {lang === 'ar'
                ? 'رقم هاتفك يبقى مخفياً تماماً حتى تقبل عرض أحد الحرفيين'
                : t.clientPhoneMasked}
            </p>
          </section>
        ) : (
          <section className="bg-surface-tint-teal rounded-xl px-4 py-3 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-secondary text-[20px] mt-0.5 shrink-0">
              verified_user
            </span>
            <p className="text-xs sm:text-sm text-on-secondary-fixed-variant leading-relaxed">
              {user.role === 'PRO'
                ? lang === 'ar'
                  ? 'حساب مهني: يمكنك تحديث نطاق التغطية والملف المهني والمحفظة من لوحة الحرفي.'
                  : lang === 'fr'
                  ? 'Compte artisan : gérez votre zone de couverture, votre profil pro et votre portefeuille depuis votre tableau de bord.'
                  : 'Artisan account: manage your service zone, pro profile, and wallet from your Pro dashboard.'
                : lang === 'ar'
                ? 'حساب مشرف: انتقل إلى لوحة الإدارة لمراجعة ملفات التوثيق وإيصالات الشحن وتفعيل الولايات.'
                : lang === 'fr'
                ? 'Compte administrateur : accédez au panneau admin pour valider les dossiers KYC, reçus et wilayas.'
                : 'Administrator account: open the admin panel to review KYC submissions, slips, and wilayas.'}
            </p>
          </section>
        )}

        {/* 3. Open Requests Section */}
        {user.role === 'CUSTOMER' && (
          <section id="requests" className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-primary">
                {lang === 'ar' ? 'الطلبات المفتوحة' : t.activeRequests}
              </h2>
              <span className="bg-secondary-container text-on-secondary-container px-2.5 py-0.5 rounded-full text-xs font-semibold">
                {openRequests.length} {lang === 'ar' ? 'نشطة' : 'active'}
              </span>
            </div>

            {openRequests.length === 0 ? (
              <div className="bg-surface-warm rounded-xl p-4 border border-border-subtle flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">tips_and_updates</span>
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-primary">
                    {lang === 'ar' ? 'كيف تبدأ أول طلب إصلاح؟' : t.noRequestsYet}
                  </h3>
                  <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                    {lang === 'ar'
                      ? 'صف المشكلة وحدد بلديتك في أقل من دقيقة، وستصلك عروض أسعار من حرفيين موثوقين دون كشف رقمك.'
                      : t.noRequestsSub}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {openRequests.map((req) => {
                  const quotesCount = req.quotes?.length || 0;
                  const accepted = req.quotes?.find((q) => q.status === 'ACCEPTED');

                  return (
                    <article
                      key={req.id}
                      className="bg-surface-container-lowest rounded-xl p-4 elevation-1 space-y-3 border border-border-subtle/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-text-primary">
                            {formatServiceName(req.service, lang)}
                          </h3>
                          <div className="flex items-center gap-1 text-text-secondary text-xs mt-0.5">
                            <span className="material-symbols-outlined text-[15px]">location_on</span>
                            <span>{formatCommuneName(req.commune, lang)}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                            req.urgency === 'EMERGENCY'
                              ? 'bg-amber-bg text-on-tertiary-fixed-variant'
                              : 'bg-surface-subtle text-on-surface-variant'
                          }`}
                        >
                          {formatUrgency(req.urgency, lang)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            accepted
                              ? 'bg-primary-fixed text-on-primary-fixed-variant'
                              : 'bg-secondary-container text-on-secondary-container'
                          }`}
                        >
                          {formatStatus(req.status, lang)}
                        </span>
                        <span className="text-xs font-semibold text-primary-container">
                          {accepted
                            ? t.chosenQuote
                            : quotesCount > 0
                            ? `${quotesCount} ${lang === 'ar' ? 'عروض أسعار' : 'devis'}`
                            : t.waitingForQuotes}
                        </span>
                      </div>

                      <Link
                        href={`/${lang}/request/track/${req.id}`}
                        className={`w-full min-h-[44px] rounded-lg font-semibold text-sm flex items-center justify-center transition-all ${
                          accepted
                            ? 'border-[1.5px] border-primary-container text-primary-container hover:bg-surface-tint-teal'
                            : 'bg-primary-container text-on-primary hover:bg-brand-emerald'
                        }`}
                      >
                        {accepted
                          ? lang === 'ar' ? 'متابعة التصليح' : t.viewQuotesAndTrack
                          : lang === 'ar' ? 'عرض العروض' : t.viewQuotesAndTrack}
                      </Link>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4. Completed Requests */}
        {user.role === 'CUSTOMER' && completedRequests.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-text-secondary">
              {lang === 'ar' ? 'الطلبات المكتملة' : 'Completed Requests'}
            </h2>
            <div className="space-y-2">
              {completedRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-surface-container-low rounded-xl px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="bg-surface-container-highest text-on-surface-variant px-2 py-0.5 rounded-md text-[11px] font-semibold">
                        {formatStatus(req.status, lang)}
                      </span>
                      <span className="text-sm font-bold text-text-primary">
                        {formatServiceName(req.service, lang)}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary">{formatCommuneName(req.commune, lang)}</p>
                  </div>
                  <Link
                    href={`/${lang}/request/track/${req.id}`}
                    className="min-h-[40px] px-2 text-secondary text-xs font-semibold hover:underline flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{lang === 'ar' ? 'التفاصيل' : 'Détails'}</span>
                    <span className="material-symbols-outlined text-[16px]">{isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}</span>
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Compact Grouped Account Section (Stitch 16) */}
        <section className="pt-2 space-y-2.5">
          <h2 className="text-sm font-bold text-text-secondary">
            {lang === 'ar' ? 'حسابي' : t.profileTitle}
          </h2>

          <div className="bg-surface-container-lowest rounded-xl elevation-1 divide-y divide-border-subtle overflow-hidden border border-border-subtle/70">
            {/* Personal Info Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setOpenSection(openSection === 'info' ? 'none' : 'info')}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between hover:bg-surface-container-low transition-colors text-start cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {user.avatarUrl ? (
                    <Image
                      src={getFileUrl(user.avatarUrl)}
                      alt={user.fullName || 'User'}
                      width={36}
                      height={36}
                      unoptimized
                      className="w-9 h-9 rounded-full object-cover border border-border-subtle"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-on-surface-variant text-[22px]">
                      person
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-bold text-text-primary">{t.personalInfo}</p>
                    <p className="text-xs text-text-secondary">
                      {user.fullName} {maskedPhone ? `• ${maskedPhone}` : ''}
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-text-tertiary text-[20px]">
                  {openSection === 'info' ? 'expand_less' : isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}
                </span>
              </button>

              {openSection === 'info' && (
                <form onSubmit={handleUpdateInfo} className="px-4 pb-4 pt-2 bg-surface-warm space-y-3 border-t border-border-subtle">
                  <div className="flex items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={avatarUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-border-strong text-xs font-semibold text-primary hover:bg-surface-subtle cursor-pointer"
                    >
                      {avatarUploading ? t.loading : t.changePhoto}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {t.fullNameLabel}
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full min-h-[44px] rounded-lg border border-border-strong bg-white px-3 text-sm outline-none focus:border-primary-container"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {t.phoneLabel}
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="w-full min-h-[44px] rounded-lg border border-border-strong bg-white px-3 text-sm outline-none focus:border-primary-container ltr-override"
                    />
                  </div>

                  {infoSuccess && (
                    <p className="text-xs font-semibold text-secondary">{infoSuccess}</p>
                  )}
                  {infoError && <p className="text-xs font-semibold text-error">{infoError}</p>}

                  <button
                    type="submit"
                    disabled={infoSubmitting}
                    className="min-h-[42px] px-5 rounded-lg bg-primary-container text-on-primary text-xs font-bold hover:bg-brand-emerald cursor-pointer disabled:opacity-50"
                  >
                    {infoSubmitting ? t.loading : t.saveChanges}
                  </button>
                </form>
              )}
            </div>

            {/* Preferred Language */}
            <div>
              <button
                type="button"
                onClick={() => setOpenSection(openSection === 'lang' ? 'none' : 'lang')}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between hover:bg-surface-container-low transition-colors text-start cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-on-surface-variant text-[22px]">translate</span>
                  <p className="text-sm font-bold text-text-primary">{t.preferredLanguage}</p>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold text-secondary">
                    {lang === 'ar' ? 'العربية' : lang === 'fr' ? 'Français' : 'English'}
                  </span>
                  <span className="material-symbols-outlined text-text-tertiary text-[20px]">
                    {openSection === 'lang' ? 'expand_less' : isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}
                  </span>
                </div>
              </button>

              {openSection === 'lang' && (
                <div className="px-4 pb-4 pt-2 bg-surface-warm border-t border-border-subtle flex items-center gap-2">
                  {(['ar', 'fr', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setLanguagePref(code);
                        router.push(`/${code}/profile`);
                      }}
                      className={`min-h-[40px] px-4 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        lang === code
                          ? 'bg-primary-container text-on-primary'
                          : 'bg-white border border-border-strong text-text-primary'
                      }`}
                    >
                      {code === 'ar' ? 'العربية' : code === 'fr' ? 'Français' : 'English'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Security & Password */}
            <div>
              <button
                type="button"
                onClick={() => setOpenSection(openSection === 'security' ? 'none' : 'security')}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between hover:bg-surface-container-low transition-colors text-start cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-on-surface-variant text-[22px]">lock</span>
                  <p className="text-sm font-bold text-text-primary">
                    {lang === 'ar' ? 'الأمان وكلمة المرور' : t.changePassword}
                  </p>
                </div>
                <span className="material-symbols-outlined text-text-tertiary text-[20px]">
                  {openSection === 'security' ? 'expand_less' : isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}
                </span>
              </button>

              {openSection === 'security' && (
                <form onSubmit={handleChangePassword} className="px-4 pb-4 pt-2 bg-surface-warm space-y-3 border-t border-border-subtle">
                  <input
                    type="password"
                    required
                    placeholder={t.currentPassword}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-border-strong bg-white px-3 text-sm outline-none"
                  />
                  <input
                    type="password"
                    required
                    placeholder={t.newPassword}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-border-strong bg-white px-3 text-sm outline-none"
                  />
                  <input
                    type="password"
                    required
                    placeholder={t.confirmPassword}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-lg border border-border-strong bg-white px-3 text-sm outline-none"
                  />
                  {pwdSuccess && <p className="text-xs font-semibold text-secondary">{pwdSuccess}</p>}
                  {pwdError && <p className="text-xs font-semibold text-error">{pwdError}</p>}
                  <button
                    type="submit"
                    disabled={pwdSubmitting}
                    className="min-h-[42px] px-5 rounded-lg bg-primary-container text-on-primary text-xs font-bold hover:bg-brand-emerald cursor-pointer disabled:opacity-50"
                  >
                    {pwdSubmitting ? t.loading : t.changePassword}
                  </button>
                </form>
              )}
            </div>

            {/* Pro Upgrade Shortcut for Customers */}
            {user.role === 'CUSTOMER' && (
              <Link
                href={`/${lang}/auth/register/pro`}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between hover:bg-surface-tint-teal transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-secondary text-[22px]">construction</span>
                  <div>
                    <p className="text-sm font-bold text-primary">{t.joinPro}</p>
                    <p className="text-xs text-text-secondary">
                      {lang === 'ar'
                        ? 'استقبل طلبات الزبائن في ولايتك'
                        : lang === 'fr'
                        ? 'Recevez des demandes locales dans votre wilaya'
                        : 'Receive local service requests'}
                    </p>
                  </div>
                </div>
                <span className="material-symbols-outlined text-text-tertiary text-[20px]">
                  {isRtlLang(lang) ? 'chevron_left' : 'chevron_right'}
                </span>
              </Link>
            )}

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[54px] px-4 py-3 flex items-center gap-3 hover:bg-error-container/30 transition-colors text-start cursor-pointer"
            >
              <span className="material-symbols-outlined text-error text-[22px]">logout</span>
              <p className="text-sm font-bold text-error">{t.logout}</p>
            </button>
          </div>
        </section>
      </div>

      <MobileBottomNav lang={lang} activeTab="account" />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO', 'ADMIN']}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ProfileContent />
      </Suspense>
    </RoleGuard>
  );
}
