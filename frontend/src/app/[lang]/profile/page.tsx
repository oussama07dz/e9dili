'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import {
  fetchCurrentUser,
  updateUserProfile,
  changePassword,
  uploadFile,
  getFileUrl,
  setAuthSession,
  clearAuthSession,
} from '@/lib/api';
import {
  User,
  Shield,
  Phone,
  Mail,
  Lock,
  Camera,
  CheckCircle,
  AlertCircle,
  LogOut,
  ChevronRight,
  ChevronLeft,
  Wrench,
  Wallet,
  Settings,
  Sparkles,
  ClipboardList,
  Calendar,
  Globe,
} from 'lucide-react';

function ProfileContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  const isRtl = isRtlLang(lang);
  const Arrow = ChevronLeft;
  const notice = searchParams?.get('notice');

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'info' | 'security' | 'role'>(notice === 'pro_only' ? 'role' : 'info');

  // Form states - Personal Info
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [languagePref, setLanguagePref] = useState('fr');
  const [infoSubmitting, setInfoSubmitting] = useState(false);
  const [infoSuccess, setInfoSuccess] = useState<string | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);

  // Form states - Change Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSubmitting, setPwdSubmitting] = useState(false);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  // Avatar Upload State
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    if (!savedToken) {
      setLoading(false);
      return;
    }
    setToken(savedToken);

    fetchCurrentUser(savedToken)
      .then((data) => {
        setUser(data);
        setFullName(data.fullName || '');
        setPhoneNumber(data.phoneNumber || '');
        setLanguagePref(data.languagePref || 'fr');
        setAuthSession(savedToken, data);
      })
      .catch((err) => {
        console.error('Error fetching profile:', err);
        const savedUser = localStorage.getItem('eqdili_user');
        if (savedUser) {
          try {
            const parsed = JSON.parse(savedUser);
            setUser(parsed);
            setFullName(parsed.fullName || '');
            setPhoneNumber(parsed.phoneNumber || '');
            setLanguagePref(parsed.languagePref || 'fr');
          } catch (e) {
            // ignore
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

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
        token,
      );

      setUser((prev: any) => ({ ...prev, ...updated }));
      localStorage.setItem('eqdili_user', JSON.stringify({ ...(user || {}), ...updated }));
      window.dispatchEvent(new Event('auth-change'));
      setInfoSuccess(t.profileUpdated);
      if (languagePref !== lang) {
        router.push(`/${languagePref}/profile`);
      }
    } catch (err: any) {
      setInfoError(err.message || (lang === 'ar' ? 'خطأ في التحديث' : lang === 'fr' ? 'Erreur lors de la mise à jour' : 'Error updating profile'));
    } finally {
      setInfoSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPwdSuccess(null);
    setPwdError(null);

    if (newPassword.length < 6) {
      setPwdError(
        lang === 'ar'
          ? 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل'
          : lang === 'fr'
          ? 'Le nouveau mot de passe doit comporter au moins 6 caractères'
          : 'New password must be at least 6 characters',
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwdError(
        lang === 'ar'
          ? 'كلمات المرور غير متطابقة'
          : lang === 'fr'
          ? 'Les mots de passe ne correspondent pas'
          : 'Passwords do not match',
      );
      return;
    }

    setPwdSubmitting(true);
    try {
      await changePassword({ currentPassword, newPassword }, token);
      setPwdSuccess(t.passwordUpdated);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPwdError(err.message || (lang === 'ar' ? 'خطأ في تغيير كلمة المرور' : lang === 'fr' ? 'Erreur lors du changement de mot de passe' : 'Error changing password'));
    } finally {
      setPwdSubmitting(false);
    }
  };

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setAvatarError(null);
    setAvatarUploading(true);

    try {
      const uploadRes = await uploadFile(file, 'image');
      const avatarUrl = uploadRes.url || uploadRes.fullUrl;

      const updated = await updateUserProfile({ avatarUrl }, token);
      setUser((prev: any) => ({ ...prev, avatarUrl }));
      const saved = localStorage.getItem('eqdili_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        parsed.avatarUrl = avatarUrl;
        localStorage.setItem('eqdili_user', JSON.stringify(parsed));
      }
      window.dispatchEvent(new Event('auth-change'));
    } catch (err: any) {
      setAvatarError(err.message || (lang === 'ar' ? 'فشل تحميل الصورة' : lang === 'fr' ? 'Échec de l’envoi de la photo' : 'Failed to upload photo'));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    router.push(`/${lang}`);
    router.refresh();
  };

  const getUserInitials = () => {
    if (!user?.fullName) return 'U';
    const parts = user.fullName.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return user.fullName.slice(0, 2).toUpperCase();
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-20">
        <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-secondary-container/50 flex items-center justify-center text-secondary mb-4">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-primary mb-2">
          {lang === 'ar' ? 'تسجيل الدخول مطلوب' : lang === 'fr' ? 'Connexion requise' : 'Login required'}
        </h1>
        <p className="text-sm text-text-secondary max-w-sm mb-6">
          {lang === 'ar'
            ? 'يرجى تسجيل الدخول للوصول إلى بيانات ملفك الشخصي وتعديلها.'
            : lang === 'fr'
            ? 'Veuillez vous connecter pour accéder à votre profil et gérer vos informations.'
            : 'Please log in to view and manage your profile details.'}
        </p>
        <Link
          href={`/${lang}/auth/login?redirect=/${lang}/profile`}
          className="px-6 py-3 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-sm font-bold shadow-sm transition-all"
        >
          {t.login}
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background py-8 md:py-12 px-4 md:px-6">
      <div className="max-w-4xl mx-auto">
        {/* Navigation back */}
        <div className="mb-6">
          <Link
            href={user.role === 'PRO' ? `/${lang}/pro` : `/${lang}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-text-secondary hover:text-primary transition-colors"
          >
            <Arrow className="w-4 h-4" />
            <span>
              {user.role === 'PRO'
                ? lang === 'ar'
                  ? 'العودة إلى لوحة الحرفي'
                  : lang === 'fr'
                  ? 'Retour à l’espace Pro'
                  : 'Back to Pro Portal'
                : lang === 'ar'
                ? 'العودة إلى الرئيسية'
                : lang === 'fr'
                ? 'Retour à l’accueil'
                : 'Back to Home'}
            </span>
          </Link>
        </div>

        {/* Notice Banner */}
        {notice === 'pro_only' && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 shadow-xs">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-sm">
                {lang === 'ar' ? 'منطقة مخصصة للحرفيين المسجلين فقط' : lang === 'fr' ? 'Accès réservé aux artisans partenaires' : 'Access restricted to partner artisans'}
              </p>
              <p className="mt-1 text-amber-800">
                {lang === 'ar'
                  ? 'أنت متصل حالياً بحساب زبون عادي. للوصول إلى لوحة طلبات الصيانة والمحفظة، يرجى التسجيل كحرفي مهني عبر الرابط أدناه.'
                  : lang === 'fr'
                  ? 'Vous êtes actuellement connecté avec un compte client. Pour consulter les demandes de dépannage et accéder au portefeuille Pro, veuillez créer un profil d’artisan ci-dessous.'
                  : 'You are currently logged in as a customer. To view repair leads and wallet credits, please set up a Pro artisan profile below.'}
              </p>
              <Link
                href={`/${lang}/auth/register/pro`}
                className="inline-flex items-center gap-1.5 mt-2.5 px-3.5 py-1.5 rounded-lg bg-secondary text-white font-bold hover:bg-secondary/90 transition-all text-xs"
              >
                <span>{lang === 'ar' ? 'ترقية الحساب كحرفي (مجاناً) ←' : lang === 'fr' ? 'Rejoindre en tant qu’artisan Pro →' : 'Upgrade to Pro Artisan →'}</span>
              </Link>
            </div>
          </div>
        )}

        {/* Profile Card Header */}
        <div className="p-6 md:p-8 rounded-3xl bg-surface-canvas border border-border-subtle shadow-sm mb-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            {/* Avatar with Upload Trigger */}
            <div className="relative group">
              {user.avatarUrl ? (
                <img
                  src={getFileUrl(user.avatarUrl)}
                  alt={user.fullName}
                  className="w-24 h-24 rounded-full object-cover border-4 border-surface-subtle shadow-md"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-primary-container text-white flex items-center justify-center font-black text-2xl shadow-md border-4 border-surface-subtle">
                  {getUserInitials()}
                </div>
              )}

              {/* Upload button overlay */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="absolute inset-0 rounded-full bg-black/40 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                title={t.changePhoto}
              >
                {avatarUploading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Camera className="w-5 h-5" />
                    <span className="text-[10px] font-bold mt-1">{t.changePhoto}</span>
                  </>
                )}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarSelect}
                className="hidden"
              />
            </div>

            {/* Profile Info Details */}
            <div className="flex-1 text-center sm:text-left rtl:sm:text-right">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-black text-primary tracking-tight">
                    {user.fullName}
                  </h1>
                  <p className="text-xs text-text-tertiary mt-0.5">
                    {user.email || user.phoneNumber || ''}
                  </p>
                </div>

                <div className="flex items-center justify-center sm:justify-start gap-2">
                  {user.role === 'ADMIN' ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                      {t.roleAdmin}
                    </span>
                  ) : user.role === 'PRO' ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      {t.rolePro}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {t.roleCustomer}
                    </span>
                  )}
                </div>
              </div>

              {avatarError && (
                <p className="text-xs text-red-600 mt-2 bg-red-50 p-2 rounded-lg border border-red-200 inline-block">
                  {avatarError}
                </p>
              )}

              {/* Quick Metadata Bar */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 mt-4 pt-4 border-t border-border-subtle text-xs text-text-secondary">
                {user.phoneNumber && (
                  <div className="flex items-center gap-1.5 font-mono">
                    <Phone className="w-3.5 h-3.5 text-secondary" />
                    <span>{user.phoneNumber}</span>
                  </div>
                )}
                {user.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-secondary" />
                    <span>{user.email}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-secondary" />
                  <span>{user.languagePref === 'ar' ? 'العربية' : user.languagePref === 'en' ? 'English' : 'Français'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-border-subtle mb-6 gap-2 sm:gap-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`flex items-center gap-2 pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'info'
                ? 'border-primary-container text-primary-container'
                : 'border-transparent text-text-secondary hover:text-primary'
            }`}
          >
            <User className="w-4 h-4" />
            <span>{t.personalInfo}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'security'
                ? 'border-primary-container text-primary-container'
                : 'border-transparent text-text-secondary hover:text-primary'
            }`}
          >
            <Lock className="w-4 h-4" />
            <span>{t.security}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('role')}
            className={`flex items-center gap-2 pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'role'
                ? 'border-primary-container text-primary-container'
                : 'border-transparent text-text-secondary hover:text-primary'
            }`}
          >
            {user.role === 'PRO' ? (
              <Wrench className="w-4 h-4" />
            ) : user.role === 'ADMIN' ? (
              <Shield className="w-4 h-4" />
            ) : (
              <ClipboardList className="w-4 h-4" />
            )}
            <span>
              {user.role === 'PRO'
                ? lang === 'ar'
                  ? 'بيانات الحرفي والخدمات'
                  : lang === 'fr'
                  ? 'Espace & Activité Pro'
                  : 'Pro Portal & Activity'
                : user.role === 'ADMIN'
                ? lang === 'ar'
                  ? 'أدوات الإدارة'
                  : lang === 'fr'
                  ? 'Administration'
                  : 'Administration'
                : lang === 'ar'
                ? 'طلباتي ونشاطي'
                : lang === 'fr'
                ? 'Mes Demandes & Activité'
                : 'My Requests & Activity'}
            </span>
          </button>
        </div>

        {/* TAB 1: Personal Info Form */}
        {activeTab === 'info' && (
          <div className="p-6 md:p-8 rounded-3xl bg-surface-canvas border border-border-subtle shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-bold text-primary">{t.personalInfo}</h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {lang === 'ar'
                  ? 'قم بتحديث اسمك، رقم هاتفك ولغة استخدام المنصة.'
                  : lang === 'fr'
                  ? 'Modifiez votre identité, votre numéro de téléphone et votre langue préférée.'
                  : 'Update your name, phone number, and preferred platform language.'}
              </p>
            </div>

            {infoError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{infoError}</span>
              </div>
            )}

            {infoSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{infoSuccess}</span>
              </div>
            )}

            <form onSubmit={handleUpdateInfo} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.fullNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Mohamed Benali"
                  className="w-full px-4 py-3 rounded-xl border border-border-subtle bg-surface-subtle focus:bg-white text-xs md:text-sm text-text-primary focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.phoneLabel}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Phone className="w-4 h-4" />
                  </span>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="0555123456"
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-xl border border-border-subtle bg-surface-subtle focus:bg-white text-xs md:text-sm font-mono text-text-primary focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                  />
                </div>
                <p className="text-[11px] text-text-tertiary mt-1">
                  {lang === 'ar'
                    ? 'رقم جزائري يبدأ بـ 05، 06 أو 07 ويتم تنسيقه تلقائياً.'
                    : lang === 'fr'
                    ? 'Numéro algérien (05, 06 ou 07).'
                    : 'Algerian phone number (05, 06 or 07).'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.emailOrPhoneLabel}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    disabled
                    value={user.email || ''}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-xl border border-border-subtle bg-surface-warm text-xs md:text-sm text-text-secondary cursor-not-allowed"
                  />
                </div>
                <p className="text-[11px] text-text-tertiary mt-1">
                  {lang === 'ar'
                    ? 'البريد الإلكتروني مرتبط بحسابك ولا يمكن تغييره مباشرة.'
                    : lang === 'fr'
                    ? 'L’adresse e-mail est liée à votre compte.'
                    : 'Email address is linked to your account.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.preferredLanguage}
                </label>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setLanguagePref('ar')}
                    className={`py-3 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      languagePref === 'ar'
                        ? 'border-primary-container bg-surface-tint-teal text-primary-container'
                        : 'border-border-subtle bg-surface-subtle text-text-secondary hover:border-border-strong'
                    }`}
                  >
                    {t.arabicLang}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguagePref('fr')}
                    className={`py-3 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      languagePref === 'fr'
                        ? 'border-primary-container bg-surface-tint-teal text-primary-container'
                        : 'border-border-subtle bg-surface-subtle text-text-secondary hover:border-border-strong'
                    }`}
                  >
                    {t.frenchLang}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguagePref('en')}
                    className={`py-3 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      languagePref === 'en'
                        ? 'border-primary-container bg-surface-tint-teal text-primary-container'
                        : 'border-border-subtle bg-surface-subtle text-text-secondary hover:border-border-strong'
                    }`}
                  >
                    {t.englishLang}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={infoSubmitting}
                  className="px-6 py-3.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-xs md:text-sm font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  {infoSubmitting ? t.saving : t.saveChanges}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: Change Password Form */}
        {activeTab === 'security' && (
          <div className="p-6 md:p-8 rounded-3xl bg-surface-canvas border border-border-subtle shadow-sm space-y-6">
            <div>
              <h2 className="text-lg font-bold text-primary">{t.security}</h2>
              <p className="text-xs text-text-secondary mt-0.5">
                {lang === 'ar'
                  ? 'قم بتعيين كلمة مرور قوية لحماية حسابك.'
                  : lang === 'fr'
                  ? 'Mettez à jour votre mot de passe pour sécuriser votre espace personnel.'
                  : 'Set a strong password to protect your account.'}
              </p>
            </div>

            {pwdError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{pwdError}</span>
              </div>
            )}

            {pwdSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{pwdSuccess}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.currentPassword}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-xl border border-border-subtle bg-surface-subtle focus:bg-white text-xs md:text-sm text-text-primary focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.newPassword}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-xl border border-border-subtle bg-surface-subtle focus:bg-white text-xs md:text-sm text-text-primary focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-text-secondary uppercase mb-1.5">
                  {t.confirmPassword}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-3 rounded-xl border border-border-subtle bg-surface-subtle focus:bg-white text-xs md:text-sm text-text-primary focus:outline-none focus:border-primary-container focus:ring-2 focus:ring-primary-container/10 transition-all"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={pwdSubmitting}
                  className="px-6 py-3.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-white text-xs md:text-sm font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  {pwdSubmitting ? t.saving : t.changePassword}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: Role Specific Section */}
        {activeTab === 'role' && (
          <div className="p-6 md:p-8 rounded-3xl bg-surface-canvas border border-border-subtle shadow-sm space-y-6">
            {user.role === 'CUSTOMER' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                    <ClipboardList className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-primary">{t.customerPortal}</h3>
                    <p className="text-xs text-text-secondary">
                      {lang === 'ar'
                        ? 'تتبع طلباتك، عروض الأسعار المستلمة، وتقييم الحرفيين بعد الخدمة.'
                        : lang === 'fr'
                        ? 'Consultez l’historique de vos demandes et suivez les devis reçus.'
                        : 'Track your requests, received quotes, and review artisans after service.'}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-surface-subtle border border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-primary">{t.myRequests}</p>
                    <p className="text-[11px] text-text-tertiary">
                      {lang === 'ar'
                        ? 'انتقل إلى لوحة التحكم لمتابعة عروض الحرفيين المقترحين.'
                        : lang === 'fr'
                        ? 'Accédez à votre tableau de bord pour voir les artisans qui ont répondu.'
                        : 'Go to your dashboard to see quotes from responding artisans.'}
                    </p>
                  </div>
                  <Link
                    href={`/${lang}`}
                    className="px-5 py-2.5 rounded-full bg-primary-container text-white text-xs font-bold hover:bg-brand-emerald transition-all shrink-0"
                  >
                    {t.myRequests}
                  </Link>
                </div>

                {/* Become a Pro Promotion Card */}
                <div className="p-5 rounded-2xl bg-surface-tint-teal/50 border border-secondary/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-secondary" />
                      <p className="text-xs font-bold text-primary">
                        {lang === 'ar' ? 'هل أنت حرفي أو فني صيانة مؤهل؟' : lang === 'fr' ? 'Êtes-vous un artisan ou une entreprise ?' : 'Are you a qualified artisan or contractor?'}
                      </p>
                    </div>
                    <p className="text-[11px] text-text-secondary max-w-md">
                      {lang === 'ar'
                        ? 'انضم إلى شبكة اقضيلي في ولاية بسكرة واستقبل طلبات صيانة يومية مباشرة من الزبائن مع 100 نقطة رصيد ترحيبية مجاناً.'
                        : lang === 'fr'
                        ? 'Rejoignez le réseau Eqdili à Biskra, recevez des demandes de dépannage ciblées et bénéficiez de 100 crédits de bienvenue offerts.'
                        : 'Join the Eqdili pro network in Biskra, receive local customer repair leads, and get 100 free welcome credits.'}
                    </p>
                  </div>
                  <Link
                    href={`/${lang}/auth/register/pro`}
                    className="px-4 py-2.5 rounded-xl bg-secondary hover:bg-secondary/90 text-white text-xs font-bold transition-all shrink-0 shadow-xs"
                  >
                    {lang === 'ar' ? 'تسجيل كحرفي برول →' : lang === 'fr' ? 'Devenir Pro →' : 'Join as Pro →'}
                  </Link>
                </div>
              </div>
            )}

            {user.role === 'PRO' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-primary">
                      {user.proProfile?.businessName || user.fullName}
                    </h3>
                    <p className="text-xs text-text-secondary">
                      {lang === 'ar' ? 'حساب حرفي مسجل في ولاية بسكرة' : lang === 'fr' ? 'Compte artisan qualifié' : 'Verified Artisan Account'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Wallet Card */}
                  <div className="p-4 rounded-2xl bg-surface-tint-teal border border-secondary/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-secondary uppercase">
                        {t.walletBalance}
                      </span>
                      <Wallet className="w-4 h-4 text-secondary" />
                    </div>
                    <p className="text-2xl font-black text-primary mt-2 font-mono">
                      {user.proProfile?.walletBalanceCredits ?? 100} {t.points}
                    </p>
                    <Link
                      href={`/${lang}/pro/wallet`}
                      className="inline-block mt-3 text-xs font-bold text-secondary hover:underline"
                    >
                      {t.rechargeWallet} →
                    </Link>
                  </div>

                  {/* KYC Status Card */}
                  <div className="p-4 rounded-2xl bg-surface-subtle border border-border-subtle">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-text-secondary uppercase">
                        {lang === 'ar' ? 'التحقق البيومتري (KYC)' : lang === 'fr' ? 'Statut de Vérification' : 'Verification Status'}
                      </span>
                      <Shield className="w-4 h-4 text-secondary" />
                    </div>
                    <p className="text-sm font-bold text-primary mt-2">
                      {user.proProfile?.kycStatus === 'APPROVED' ? (
                        <span className="text-emerald-700">
                          {lang === 'ar' ? '✓ تم التحقق بنجاح (معتمد)' : lang === 'fr' ? '✓ Profil Vérifié' : '✓ Verified Profile'}
                        </span>
                      ) : user.proProfile?.kycStatus === 'PENDING' ? (
                        <span className="text-amber-700">
                          {lang === 'ar' ? '⏳ قيد المراجعة الإدارية' : lang === 'fr' ? '⏳ En attente de vérification' : '⏳ Pending Admin Verification'}
                        </span>
                      ) : (
                        <span className="text-text-tertiary">
                          {lang === 'ar' ? 'غير مكتمل' : lang === 'fr' ? 'Non soumis' : 'Not submitted'}
                        </span>
                      )}
                    </p>
                    <Link
                      href={`/${lang}/pro`}
                      className="inline-block mt-3 text-xs font-bold text-secondary hover:underline"
                    >
                      {lang === 'ar' ? 'لوحة الحرفي' : lang === 'fr' ? 'Espace Pro' : 'Pro Portal'} →
                    </Link>
                  </div>
                </div>

                <div className="pt-2">
                  <Link
                    href={`/${lang}/pro/profile`}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-secondary text-secondary hover:bg-surface-tint-teal text-xs font-bold transition-all"
                  >
                    <Settings className="w-4 h-4" />
                    <span>
                      {lang === 'ar'
                        ? 'تعديل الخدمات المقدمة ونطاق التغطية بالكيلومتر'
                        : lang === 'fr'
                        ? 'Gérer les prestations et le rayon de déplacement'
                        : 'Manage services offered & coverage radius'}
                    </span>
                  </Link>
                </div>
              </div>
            )}

            {user.role === 'ADMIN' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-primary">
                      {lang === 'ar' ? 'لوحة الإدارة والتحكم' : lang === 'fr' ? 'Panneau d’administration' : 'Admin Console'}
                    </h3>
                    <p className="text-xs text-text-secondary">
                      {lang === 'ar'
                        ? 'مراجعة ملفات الحرفيين، وصولات بريدي موب، وإدارة الولايات.'
                        : lang === 'fr'
                        ? 'Validation des dossiers KYC, validation des virements BaridiMob et gestion des wilayas.'
                        : 'Review KYC documents, BaridiMob slips, and manage active wilayas.'}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/${lang}/admin`}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold transition-all shadow-sm"
                >
                  <span>{lang === 'ar' ? 'الدخول إلى لوحة الإدارة' : lang === 'fr' ? 'Accéder au panneau d’administration' : 'Enter Admin Console'}</span>
                  <Arrow className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* LOGOUT DEDICATED CARD */}
        <div className="mt-8 p-6 rounded-3xl bg-red-50/50 border border-red-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-red-900">{t.logout}</h3>
            <p className="text-xs text-red-700/80 mt-0.5">
              {lang === 'ar'
                ? 'سيتم إنهاء الجلسة والعودة إلى الصفحة الرئيسية.'
                : lang === 'fr'
                ? 'Mettez fin à votre session en toute sécurité.'
                : 'Safely end your session and return to the home page.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-2 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
