'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatWilayaName,
  formatCommuneName,
} from '@/lib/translations';
import {
  fetchAdminStats,
  fetchAdminPendingKyc,
  reviewKyc,
  fetchAdminSlips,
  reviewSlip,
  fetchAdminWilayas,
  toggleWilaya,
  getFileUrl,
  clearAuthSession,
} from '@/lib/api';
import {
  AdminStats,
  ProProfileSummary,
  WalletTransaction,
  WilayaSummary,
  getErrorMessage,
} from '@/lib/types';
import AdminShell from '@/components/AdminShell';

interface AuditEntry {
  id: string;
  text: string;
  time: string;
}

function AdminDashboardContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const [activeTab, setActiveTab] = useState<'kyc' | 'slips' | 'wilayas'>('kyc');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Data
  const [pendingKyc, setPendingKyc] = useState<ProProfileSummary[]>([]);
  const [slips, setSlips] = useState<WalletTransaction[]>([]);
  const [wilayas, setWilayas] = useState<WilayaSummary[]>([]);
  const [wilayaSearch, setWilayaSearch] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);

  // Modal State
  const [modalState, setModalState] = useState<{
    open: boolean;
    type: 'inspect' | 'approve_kyc' | 'reject_kyc' | 'toggle_wilaya' | 'inspect_slip' | null;
    target?: (ProProfileSummary & Partial<WilayaSummary>) | null;
  }>({ open: false, type: null });
  const [reasonInput, setReasonInput] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const pushAudit = (text: string) => {
    const time = new Date().toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setAuditLogs((prev) => [{ id: String(Date.now()), text, time }, ...prev].slice(0, 6));
  };

  const fetchAndApplyData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      queueMicrotask(() => {
        setError(lang === 'ar' ? 'يرجى تسجيل الدخول بحساب مسؤول (ADMIN)' : 'Admin login required');
        setLoading(false);
      });
      return;
    }

    Promise.all([
      fetchAdminStats(token),
      fetchAdminPendingKyc(token),
      fetchAdminSlips(token),
      fetchAdminWilayas(token),
    ])
      .then(([statsData, kycData, slipsData, wilayasData]) => {
        if (statsData) setStats(statsData as AdminStats);
        if (Array.isArray(kycData)) setPendingKyc(kycData as ProProfileSummary[]);
        if (Array.isArray(slipsData)) setSlips(slipsData as WalletTransaction[]);
        if (Array.isArray(wilayasData)) setWilayas(wilayasData as WilayaSummary[]);
      })
      .catch((err: unknown) => {
        const msg = getErrorMessage(err, '');
        if (msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('forbidden')) {
          clearAuthSession();
          router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/admin`)}&notice=admin_only`);
          return;
        }
        setError(msg || 'Failed to load admin data');
      })
      .finally(() => setLoading(false));
  }, [lang, router]);

  const loadAllData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      setLoading(true);
      setError(null);
    }
    fetchAndApplyData();
  }, [fetchAndApplyData]);

  useEffect(() => {
    fetchAndApplyData();
  }, [fetchAndApplyData]);

  const handleConfirmModal = async () => {
    const token = localStorage.getItem('eqdili_token');
    if (!token || !modalState.type || !modalState.target) {
      setModalState({ open: false, type: null });
      return;
    }

    setActionLoading(true);
    try {
      if (modalState.type === 'approve_kyc') {
        await reviewKyc(String(modalState.target.proId || modalState.target.id || ''), { status: 'APPROVED' }, token);
        pushAudit(
          lang === 'ar'
            ? `قبول توثيق الحرفي: ${modalState.target.businessName || modalState.target.user?.fullName || ''}`
            : `Approved KYC: ${modalState.target.businessName || ''}`
        );
      } else if (modalState.type === 'reject_kyc') {
        await reviewKyc(
          String(modalState.target.proId || modalState.target.id || ''),
          { status: 'REJECTED', rejectionReason: reasonInput.trim() || undefined },
          token
        );
        pushAudit(
          lang === 'ar'
            ? `رفض توثيق الحرفي: ${modalState.target.businessName || modalState.target.user?.fullName || ''}`
            : `Rejected KYC: ${modalState.target.businessName || ''}`
        );
      } else if (modalState.type === 'toggle_wilaya' && modalState.target.code !== undefined) {
        await toggleWilaya(modalState.target.code, token);
        pushAudit(
          lang === 'ar'
            ? `${modalState.target.isActive ? 'تعطيل' : 'تفعيل'} ولاية ${formatWilayaName(modalState.target, lang)}`
            : `Toggled wilaya ${modalState.target.code}`
        );
      }
      setModalState({ open: false, type: null });
      setReasonInput('');
      loadAllData();
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Action failed'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleSlipAction = async (txId: string, action: 'APPROVE' | 'REJECT') => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;
    setActionLoading(true);
    try {
      await reviewSlip(txId, { action }, token);
      pushAudit(
        lang === 'ar'
          ? `${action === 'APPROVE' ? 'اعتماد' : 'رفض'} إيصال بريدي موب #${txId.slice(0, 6)}`
          : `${action} slip #${txId.slice(0, 6)}`
      );
      loadAllData();
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Slip review failed'));
    } finally {
      setActionLoading(false);
    }
  };

  const filteredWilayas = wilayas.filter((w) => {
    const q = wilayaSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      formatWilayaName(w, lang).toLowerCase().includes(q) ||
      String(w.code).includes(q)
    );
  });

  const pendingSlipsCount = slips.filter((s) => s.status === 'PENDING').length;

  return (
    <AdminShell
      lang={lang}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pendingKycCount={pendingKyc.length}
      pendingSlipsCount={pendingSlipsCount}
    >
      {/* Compact Stats Row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'المستخدمون' : 'Users'}
            </span>
            <p className="text-xl font-bold text-primary mt-1 font-mono">{stats.totalUsers ?? 0}</p>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'الحرفيون' : 'Pros'}
            </span>
            <p className="text-xl font-bold text-primary mt-1 font-mono">{stats.totalPros ?? 0}</p>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'طلبات الخدمة' : 'Requests'}
            </span>
            <p className="text-xl font-bold text-primary mt-1 font-mono">{stats.totalRequests ?? 0}</p>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'العروض' : 'Quotes'}
            </span>
            <p className="text-xl font-bold text-primary mt-1 font-mono">{stats.totalQuotes ?? 0}</p>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'بانتظار KYC' : 'Pending KYC'}
            </span>
            <p className="text-xl font-bold text-amberTrust mt-1 font-mono">{pendingKyc.length}</p>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-4 elevation-1 border border-border-subtle">
            <span className="text-[11px] font-semibold text-text-tertiary">
              {lang === 'ar' ? 'الولايات النشطة' : 'Active Wilayas'}
            </span>
            <p className="text-xl font-bold text-secondary mt-1 font-mono">
              {wilayas.filter((w) => w.isActive).length}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-error-container text-on-error-container text-xs font-semibold flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAllData}
            className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary cursor-pointer"
          >
            {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* Main 8+4 Grid (Stitch 12) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 8-col Main Operations Queue */}
        <section className="xl:col-span-8 bg-surface-container-lowest rounded-xl p-5 sm:p-6 elevation-1 space-y-5">
          {activeTab === 'kyc' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-subtle">
                <div>
                  <h1 className="text-xl font-bold text-primary">
                    {lang === 'ar'
                      ? 'طابور مراجعة توثيق الحرفيين (KYC)'
                      : lang === 'fr'
                      ? 'File de validation KYC des artisans'
                      : 'Artisan KYC Review Queue'}
                  </h1>
                  <p className="text-xs sm:text-sm text-text-secondary mt-1">
                    {lang === 'ar'
                      ? 'مراجعة بطاقات التعريف البيومترية وتأكيد أهلية الحرفيين قبل تفعيل الحساب.'
                      : 'Inspect biometric ID cards before approving artisan accounts.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadAllData}
                  className="min-h-[38px] px-3.5 rounded-lg bg-surface-subtle hover:bg-surface-container-high text-xs font-semibold text-primary flex items-center gap-1.5 self-start cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
                </button>
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <div key={i} className="rounded-xl border border-border-subtle p-5 animate-pulse space-y-3">
                      <div className="h-5 w-48 bg-surface-container-high rounded" />
                      <div className="h-4 w-72 bg-surface-container-low rounded" />
                    </div>
                  ))}
                </div>
              ) : pendingKyc.length === 0 ? (
                <div className="py-12 px-6 rounded-xl bg-surface-subtle text-center">
                  <span className="material-symbols-outlined text-[40px] text-secondary mb-2">task_alt</span>
                  <h3 className="text-base font-bold text-primary">
                    {lang === 'ar' ? 'لا توجد طلبات توثيق معلقة حالياً' : 'No pending KYC requests'}
                  </h3>
                  <p className="text-xs text-text-secondary mt-1">
                    {lang === 'ar' ? 'تمت مراجعة جميع ملفات الحرفيين.' : 'All artisan submissions have been reviewed.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingKyc.map((item) => {
                    const name = item.businessName || item.user?.fullName || 'Artisan';
                    const phone = item.user?.phoneNumber || '';
                    const loc = item.commune
                      ? `${formatWilayaName(item.wilaya, lang)} — ${formatCommuneName(item.commune, lang)}`
                      : item.wilayaCode
                      ? `${lang === 'ar' ? 'ولاية' : 'Wilaya'} ${item.wilayaCode}`
                      : '';

                    return (
                      <article
                        key={item.id || item.proId}
                        className="rounded-xl border border-border-subtle bg-surface-canvas p-5 transition-all hover:border-outline-variant"
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base font-bold text-text-primary">{name}</h2>
                              {phone && (
                                <span className="text-xs text-text-tertiary font-mono" dir="ltr">
                                  {phone}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-4 text-text-secondary text-xs">
                              {loc && (
                                <span className="inline-flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[16px] text-primary-container">
                                    location_on
                                  </span>
                                  <span>{loc}</span>
                                </span>
                              )}
                              {(item.kycNinNumber || item.ninNumber) && (
                                <span className="font-mono">NIN: {item.kycNinNumber || item.ninNumber}</span>
                              )}
                            </div>
                          </div>

                          {/* Privacy-safe masked thumbnails */}
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="relative w-20 h-14 rounded-lg overflow-hidden border border-border-subtle bg-surface-subtle">
                              {(item.kycIdCardFrontUrl || item.idCardFrontUrl) && (
                                <Image
                                  src={getFileUrl(item.kycIdCardFrontUrl || item.idCardFrontUrl)}
                                  alt="ID Front"
                                  fill
                                  sizes="80px"
                                  unoptimized
                                  className="object-cover blur-[2px]"
                                />
                              )}
                              <span className="absolute inset-0 bg-forest-dark/45 flex items-center justify-center text-on-primary text-[11px] font-semibold">
                                {lang === 'ar' ? 'الوجه' : 'Recto'}
                              </span>
                            </div>
                            <div className="relative w-20 h-14 rounded-lg overflow-hidden border border-border-subtle bg-surface-subtle">
                              {(item.kycIdCardBackUrl || item.idCardBackUrl) && (
                                <Image
                                  src={getFileUrl(item.kycIdCardBackUrl || item.idCardBackUrl)}
                                  alt="ID Back"
                                  fill
                                  sizes="80px"
                                  unoptimized
                                  className="object-cover blur-[2px]"
                                />
                              )}
                              <span className="absolute inset-0 bg-forest-dark/45 flex items-center justify-center text-on-primary text-[11px] font-semibold">
                                {lang === 'ar' ? 'الظهر' : 'Verso'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setModalState({ open: true, type: 'inspect', target: item })}
                            className="min-h-[42px] px-4 rounded-lg border border-primary-container text-primary-container hover:bg-surface-tint-teal text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]">visibility</span>
                            <span>{lang === 'ar' ? 'معاينة' : 'Inspecter'}</span>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setModalState({ open: true, type: 'approve_kyc', target: item })}
                              className="min-h-[42px] px-4 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]">check_circle</span>
                              <span>{lang === 'ar' ? 'قبول' : 'Approuver'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setModalState({ open: true, type: 'reject_kyc', target: item })}
                              className="min-h-[42px] px-4 rounded-lg bg-error-container/70 hover:bg-error-container text-on-error-container text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]">cancel</span>
                              <span>{lang === 'ar' ? 'رفض مع السبب' : 'Rejeter'}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'slips' && (
            <>
              <div className="pb-4 border-b border-border-subtle">
                <h1 className="text-xl font-bold text-primary">
                  {lang === 'ar' ? 'مراجعة إيصالات بريدي موب (BaridiMob)' : 'Validation des reçus BaridiMob'}
                </h1>
                <p className="text-xs sm:text-sm text-text-secondary mt-1">
                  {lang === 'ar'
                    ? 'التحقق من وصول التحويلات البريدية واعتماد شحن نقاط الحرفيين.'
                    : 'Vérifiez les justificatifs de virement avant de créditer les artisans.'}
                </p>
              </div>

              {slips.length === 0 ? (
                <div className="py-12 px-6 rounded-xl bg-surface-subtle text-center">
                  <span className="material-symbols-outlined text-[40px] text-secondary mb-2">receipt_long</span>
                  <p className="text-sm font-bold text-primary">
                    {lang === 'ar' ? 'لا توجد إيصالات بانتظار المراجعة' : 'Aucun reçu en attente'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {slips.map((slip) => (
                    <article
                      key={slip.id}
                      className="rounded-xl border border-border-subtle bg-surface-canvas p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-primary">
                            {slip.pro?.businessName || slip.pro?.user?.fullName || 'Artisan'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-xs font-semibold">
                            {slip.status}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary">
                          {Number(slip.amountDzd || 0).toLocaleString()} DZD • +{slip.creditsDelta ?? slip.amountCredits ?? 0} {t.points}
                        </p>
                        {slip.notes && <p className="text-xs text-text-tertiary">{slip.notes}</p>}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {slip.proofImageUrl && (
                          <a
                            href={getFileUrl(slip.proofImageUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[40px] px-3 rounded-lg border border-primary-container text-primary-container text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                            <span>{lang === 'ar' ? 'عرض الوصل' : 'Voir'}</span>
                          </a>
                        )}
                        {slip.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleSlipAction(slip.id, 'APPROVE')}
                              className="min-h-[40px] px-4 rounded-lg bg-primary-container text-on-primary text-xs font-semibold cursor-pointer"
                            >
                              {lang === 'ar' ? 'اعتماد' : 'Approuver'}
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleSlipAction(slip.id, 'REJECT')}
                              className="min-h-[40px] px-4 rounded-lg bg-error-container text-on-error-container text-xs font-semibold cursor-pointer"
                            >
                              {lang === 'ar' ? 'رفض' : 'Rejeter'}
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'wilayas' && (
            <div className="space-y-4">
              <div className="pb-3 border-b border-border-subtle">
                <h1 className="text-xl font-bold text-primary">
                  {lang === 'ar' ? 'إدارة الولايات النشطة (58 ولاية)' : 'Gestion des 58 Wilayas'}
                </h1>
                <p className="text-xs sm:text-sm text-text-secondary mt-1">
                  {lang === 'ar'
                    ? 'تتحكم قاعدة البيانات في الولايات المتوفرة للزبائن والحرفيين.'
                    : 'Activez ou désactivez les wilayas directement en base de données.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto">
                {filteredWilayas.map((w) => (
                  <div
                    key={w.code}
                    className="p-3.5 rounded-lg border border-border-subtle flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-text-primary">{formatWilayaName(w, lang)}</div>
                      <div className={`text-xs font-mono ${w.isActive ? 'text-secondary' : 'text-text-tertiary'}`}>
                        is_active: {String(Boolean(w.isActive))}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(w.isActive)}
                      onClick={() => setModalState({ open: true, type: 'toggle_wilaya', target: w })}
                      className="min-w-[48px] min-h-[40px] flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-all ${
                          w.isActive
                            ? 'bg-secondary justify-start'
                            : 'bg-surface-container-highest justify-end'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-on-primary shadow-sm" />
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 4-col Beside — Wilaya & Commune Availability Controls (Stitch 12) */}
        <section className="xl:col-span-4 bg-surface-container-lowest rounded-xl p-5 elevation-1 flex flex-col gap-4">
          <div>
            <h2 className="text-base font-bold text-primary">
              {lang === 'ar' ? 'إدارة توفر الولايات' : 'Disponibilité des Wilayas'}
            </h2>
            <p className="text-xs text-text-secondary mt-1">
              {lang === 'ar' ? 'تحديث حالة التفعيل (is_active) في قاعدة البيانات.' : 'Mise à jour de is_active en base.'}
            </p>
          </div>

          <div className="relative">
            <span className="absolute start-3 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-secondary">
              <span className="material-symbols-outlined text-[20px]">
                search
              </span>
            </span>
            <input
              type="search"
              value={wilayaSearch}
              onChange={(e) => setWilayaSearch(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث عن ولاية...' : 'Rechercher une wilaya...'}
              className="w-full min-h-[42px] ps-10 pe-4 rounded-lg border border-border-subtle bg-surface-canvas text-xs text-text-primary placeholder:text-text-tertiary outline-none focus:border-primary-container"
            />
          </div>

          <div className="p-3 rounded-lg bg-amber-bg/60 border border-amber-star/30 flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] text-on-tertiary-fixed-variant shrink-0 mt-0.5">
              info
            </span>
            <p className="text-[11px] text-on-tertiary-fixed-variant">
              {lang === 'ar'
                ? 'يتطلب تغيير حالة التوفر تأكيداً صريحاً قبل تطبيقه على طلبات العملاء.'
                : 'Le changement de disponibilité demande une confirmation explicite.'}
            </p>
          </div>

          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pe-1">
            {filteredWilayas.map((w) => (
              <div
                key={w.code}
                className="p-3 rounded-lg border border-border-subtle flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-text-primary">{formatWilayaName(w, lang)}</div>
                  <div className={`text-[11px] font-mono ${w.isActive ? 'text-secondary' : 'text-text-tertiary'}`}>
                    is_active: {String(Boolean(w.isActive))}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(w.isActive)}
                  onClick={() => setModalState({ open: true, type: 'toggle_wilaya', target: w })}
                  className="min-w-[48px] min-h-[40px] flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-all ${
                      w.isActive
                        ? 'bg-secondary justify-start'
                        : 'bg-surface-container-highest justify-end'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-on-primary shadow-sm" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Audit-History Strip */}
      <section className="bg-surface-container-lowest rounded-xl p-5 elevation-1">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary-container">history</span>
            <h2 className="text-base font-bold text-primary">
              {lang === 'ar' ? 'سجل التدقيق والتغييرات' : 'Journal d’audit'}
            </h2>
          </div>
          <span className="text-xs text-text-secondary">
            {lang === 'ar' ? 'آخر العمليات المسجلة' : 'Actions récentes'}
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-text-tertiary">
            {lang === 'ar'
              ? 'ستظهر هنا العمليات الإدارية المنفذة خلال هذه الجلسة.'
              : 'Les actions administratives effectuées apparaîtront ici.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {auditLogs.map((entry) => (
              <div key={entry.id} className="p-3 rounded-lg bg-surface-tint-teal border border-secondary/20 flex items-start gap-2.5">
                <span className="w-2 h-2 rounded-full bg-secondary mt-2 shrink-0" />
                <div className="text-xs text-text-primary">
                  <p className="font-semibold">{entry.text}</p>
                  <span className="text-[11px] text-text-secondary">{entry.time}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Confirmation & Inspection Modal */}
      {modalState.open && modalState.target && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-forest-dark/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface-container-lowest rounded-xl max-w-lg w-full p-6 elevation-3 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-primary">
                  {modalState.type === 'inspect'
                    ? lang === 'ar' ? 'معاينة وثائق الحرفي' : 'Inspection KYC'
                    : modalState.type === 'approve_kyc'
                    ? lang === 'ar' ? 'تأكيد قبول الحرفي' : 'Confirmer l’approbation'
                    : modalState.type === 'reject_kyc'
                    ? lang === 'ar' ? 'رفض طلب التوثيق' : 'Rejeter le dossier KYC'
                    : modalState.target.isActive
                    ? lang === 'ar' ? `تعطيل ${formatWilayaName(modalState.target, lang)}؟` : 'Désactiver la wilaya ?'
                    : lang === 'ar' ? `تفعيل ${formatWilayaName(modalState.target, lang)}؟` : 'Activer la wilaya ?'}
                </h3>
                <p className="text-xs text-text-secondary mt-1">
                  {modalState.type === 'toggle_wilaya'
                    ? modalState.target.isActive
                      ? lang === 'ar' ? 'سيتم إيقاف استقبال الطلبات الجديدة في هذه الولاية.' : 'Les nouvelles demandes seront suspendues.'
                      : lang === 'ar' ? 'سيتم فتح استقبال الطلبات الجديدة في هذه الولاية فوراً.' : 'Les nouvelles demandes seront ouvertes.'
                    : modalState.target.businessName || modalState.target.user?.fullName || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalState({ open: false, type: null })}
                className="w-9 h-9 rounded-lg hover:bg-surface-container-low flex items-center justify-center text-text-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {modalState.type === 'inspect' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-surface-subtle border border-border-subtle space-y-1.5">
                  <span className="text-xs font-semibold text-text-secondary">
                    {lang === 'ar' ? 'الوجه الأمامي' : 'Recto'}
                  </span>
                  {(modalState.target.kycIdCardFrontUrl || modalState.target.idCardFrontUrl) && (
                    <Image
                      src={getFileUrl(modalState.target.kycIdCardFrontUrl || modalState.target.idCardFrontUrl)}
                      alt="Front ID"
                      width={400}
                      height={144}
                      unoptimized
                      className="w-full h-36 object-cover rounded"
                    />
                  )}
                </div>
                <div className="p-2.5 rounded-lg bg-surface-subtle border border-border-subtle space-y-1.5">
                  <span className="text-xs font-semibold text-text-secondary">
                    {lang === 'ar' ? 'الوجه الخلفي' : 'Verso'}
                  </span>
                  {(modalState.target.kycIdCardBackUrl || modalState.target.idCardBackUrl) && (
                    <Image
                      src={getFileUrl(modalState.target.kycIdCardBackUrl || modalState.target.idCardBackUrl)}
                      alt="Back ID"
                      width={400}
                      height={144}
                      unoptimized
                      className="w-full h-36 object-cover rounded"
                    />
                  )}
                </div>
              </div>
            )}

            {modalState.type === 'reject_kyc' && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-text-primary">
                  {lang === 'ar' ? 'سبب الرفض المرسل للحرفي' : 'Motif du refus'}
                </label>
                <textarea
                  rows={3}
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: الصورة غير واضحة...' : 'Ex: Document illisible...'}
                  className="w-full rounded-lg border border-border-subtle p-3 text-sm outline-none focus:border-primary-container"
                />
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalState({ open: false, type: null })}
                className="min-h-[42px] px-4 rounded-lg border border-border-subtle text-text-primary hover:bg-surface-container-low text-xs font-semibold cursor-pointer"
              >
                {lang === 'ar' ? 'إغلاق' : 'Fermer'}
              </button>
              {modalState.type !== 'inspect' && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleConfirmModal}
                  className={`min-h-[42px] px-5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    modalState.type === 'reject_kyc'
                      ? 'bg-error text-on-error'
                      : 'bg-primary-container text-on-primary'
                  }`}
                >
                  {actionLoading ? t.loading : lang === 'ar' ? 'تأكيد وتطبيق' : 'Confirmer'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
