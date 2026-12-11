'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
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
} from '@/lib/api';
import {
  ShieldAlert,
  ShieldCheck,
  Building,
  MapPin,
  Check,
  X,
  Users,
  Coins,
  FileText,
  AlertCircle,
  ExternalLink,
  RotateCcw,
  Sliders,
} from 'lucide-react';

function AdminDashboardContent() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);

  const [activeTab, setActiveTab] = useState<'kyc' | 'slips' | 'wilayas'>('kyc');
  const [stats, setStats] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tab Data
  const [pendingKyc, setPendingKyc] = useState<any[]>([]);
  const [slips, setSlips] = useState<any[]>([]);
  const [wilayas, setWilayas] = useState<any[]>([]);

  // Action States
  const [actionLoadingId, setActionLoadingId] = useState<string | number | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const loadAllData = () => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setError(
        lang === 'ar'
          ? 'يرجى تسجيل الدخول بحساب مسؤول (ADMIN)'
          : lang === 'fr'
          ? 'Connexion administrateur requise'
          : 'Admin login required'
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    Promise.all([
      fetchAdminStats(token).catch((err) => {
        console.error(err);
        return null;
      }),
      fetchAdminPendingKyc(token).catch((err) => {
        console.error(err);
        return [];
      }),
      fetchAdminSlips(token).catch((err) => {
        console.error(err);
        return [];
      }),
      fetchAdminWilayas(token).catch((err) => {
        console.error(err);
        return [];
      }),
    ])
      .then(([statsData, kycData, slipsData, wilayasData]) => {
        if (statsData) setStats(statsData);
        if (Array.isArray(kycData)) setPendingKyc(kycData);
        if (Array.isArray(slipsData)) setSlips(slipsData);
        if (Array.isArray(wilayasData)) setWilayas(wilayasData);
      })
      .catch((err) => {
        setError(
          err.message ||
            (lang === 'ar'
              ? 'حدث خطأ أثناء تحميل البيانات'
              : lang === 'fr'
              ? 'Erreur lors du chargement des données'
              : 'Error loading admin data')
        );
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const handleKycReview = async (proId: string, status: 'APPROVED' | 'REJECTED') => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    let reason: string | undefined = undefined;
    if (status === 'REJECTED') {
      const input = prompt(
        lang === 'ar'
          ? 'سبب الرفض (اختياري):'
          : lang === 'fr'
          ? 'Motif du refus (optionnel) :'
          : 'Rejection reason (optional):'
      );
      if (input === null) return; // user cancelled
      reason = input || undefined;
    }

    setActionLoadingId(proId);
    try {
      await reviewKyc(proId, { status, rejectionReason: reason }, token);
      loadAllData();
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ أثناء مراجعة التوثيق' : lang === 'fr' ? 'Erreur lors de la validation KYC' : 'Error reviewing KYC'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSlipReview = async (txId: string, action: 'APPROVE' | 'REJECT') => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    setActionLoadingId(txId);
    try {
      await reviewSlip(txId, { action }, token);
      loadAllData();
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ أثناء مراجعة الإيصال' : lang === 'fr' ? 'Erreur lors de la validation du reçu' : 'Error reviewing receipt'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleWilaya = async (code: number) => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    setActionLoadingId(code);
    try {
      await toggleWilaya(code, token);
      loadAllData();
    } catch (err: any) {
      alert(err.message || (lang === 'ar' ? 'خطأ أثناء تغيير حالة الولاية' : lang === 'fr' ? 'Erreur lors du changement de statut de la wilaya' : 'Error toggling wilaya status'));
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-10">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-secondary" />
            <h1 className="text-2xl sm:text-3xl font-black text-primary">
              {lang === 'ar' ? 'لوحة إدارة منصة اقضيلي' : lang === 'fr' ? 'Console d’Administration Eqdili' : 'Eqdili Administration Console'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            {lang === 'ar'
              ? 'مراقبة التوثيق البيومتري (KYC)، تسوية مدفوعات بريدي موب، وتفعيل الولايات.'
              : lang === 'fr'
              ? 'Validation KYC, validation des virements BaridiMob et gestion des 58 Wilayas.'
              : 'Biometric KYC verification, BaridiMob payment settlements, and 58 Wilayas management.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadAllData}
          className="px-4 py-2 rounded-full border border-border-strong text-xs font-bold text-text-secondary hover:bg-surface-subtle transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'تحديث البيانات' : lang === 'fr' ? 'Actualiser' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Stats Grid */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'المستخدمين' : lang === 'fr' ? 'Total Users' : 'Total Users'}
            </span>
            <p className="text-xl font-black text-primary mt-1 font-mono">{stats.totalUsers}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'الحرفيون' : lang === 'fr' ? 'Artisans Pro' : 'Pro Artisans'}
            </span>
            <p className="text-xl font-black text-primary mt-1 font-mono">{stats.totalPros}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'توثيق معتمد' : lang === 'fr' ? 'KYC Approuvés' : 'Approved KYC'}
            </span>
            <p className="text-xl font-black text-secondary mt-1 font-mono">{stats.approvedPros}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'الطلبات' : lang === 'fr' ? 'Demandes' : 'Requests'}
            </span>
            <p className="text-xl font-black text-primary mt-1 font-mono">{stats.totalRequests}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'العروض' : lang === 'fr' ? 'Devis Envoyés' : 'Quotes Sent'}
            </span>
            <p className="text-xl font-black text-primary mt-1 font-mono">{stats.totalQuotes}</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-border-subtle shadow-xs">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'الولايات المفعلة' : lang === 'fr' ? 'Wilayas Actives' : 'Active Wilayas'}
            </span>
            <p className="text-xl font-black text-primary mt-1 font-mono">{stats.activeWilayas} / 58</p>
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex border-b border-border-subtle mb-6 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('kyc')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'kyc'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{lang === 'ar' ? 'توثيق الهوية البيومترية' : lang === 'fr' ? 'Dossiers KYC' : 'KYC Verification'}</span>
          {pendingKyc.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
              {pendingKyc.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('slips')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'slips'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إيصالات بريدي موب' : lang === 'fr' ? 'Reçus BaridiMob' : 'BaridiMob Slips'}</span>
          {slips.filter((s) => s.status === 'PENDING').length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
              {slips.filter((s) => s.status === 'PENDING').length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('wilayas')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'wilayas'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إدارة 58 ولاية' : lang === 'fr' ? 'Wilayas & Expansion' : '58 Wilayas & Expansion'}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-text-secondary text-xs">
            {lang === 'ar' ? 'جاري تحميل البيانات الإدارية...' : lang === 'fr' ? 'Chargement des données administratives...' : 'Loading administrative data...'}
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: KYC REVIEWS */}
          {activeTab === 'kyc' && (
            <div>
              {pendingKyc.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-3xl border border-border-subtle">
                  <Check className="w-10 h-10 text-secondary mx-auto mb-2" />
                  <p className="text-sm font-bold text-primary">
                    {lang === 'ar' ? 'لا توجد طلبات توثيق معلقة حالياً' : lang === 'fr' ? 'Aucun dossier KYC en attente' : 'No pending KYC verification requests'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {pendingKyc.map((pro) => (
                    <div key={pro.id} className="p-6 rounded-3xl bg-white border border-border-subtle shadow-sm flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h3 className="text-base font-bold text-primary">{pro.user?.fullName}</h3>
                            <p className="text-xs text-text-tertiary font-mono">{pro.user?.phoneNumber}</p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            pro.kycStatus === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {pro.kycStatus}
                          </span>
                        </div>

                        <div className="p-3 rounded-2xl bg-surface-warm text-xs flex flex-col gap-1 mb-4">
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'النشاط:' : lang === 'fr' ? 'Activité :' : 'Trade:'}</span>
                            <span className="font-bold text-primary">{pro.businessName}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'البلدية:' : lang === 'fr' ? 'Commune :' : 'Commune:'}</span>
                            <span className="font-bold text-primary">
                              {formatCommuneName(pro.commune, lang)} ({formatWilayaName(pro.wilaya, lang)})
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'رقم التعريف الوطني:' : lang === 'fr' ? 'NIN (18 chiffres) :' : 'NIN (18 digits):'}</span>
                            <span className="font-mono font-bold text-secondary">{pro.kycNinNumber || 'Non renseigné'}</span>
                          </div>
                        </div>

                        {/* ID Document Previews */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {pro.kycIdCardFrontUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewImage(getFileUrl(pro.kycIdCardFrontUrl))}
                              className="p-2 rounded-xl border border-border-subtle hover:border-secondary flex flex-col items-center gap-1 text-[11px] cursor-pointer"
                            >
                              <img src={getFileUrl(pro.kycIdCardFrontUrl)} alt="CNI Recto" className="w-full h-16 object-cover rounded-lg" />
                              <span className="font-bold text-text-secondary">CNI Recto 🔍</span>
                            </button>
                          )}
                          {pro.kycIdCardBackUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewImage(getFileUrl(pro.kycIdCardBackUrl))}
                              className="p-2 rounded-xl border border-border-subtle hover:border-secondary flex flex-col items-center gap-1 text-[11px] cursor-pointer"
                            >
                              <img src={getFileUrl(pro.kycIdCardBackUrl)} alt="CNI Verso" className="w-full h-16 object-cover rounded-lg" />
                              <span className="font-bold text-text-secondary">CNI Verso 🔍</span>
                            </button>
                          )}
                          {pro.kycArtisanCardUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewImage(getFileUrl(pro.kycArtisanCardUrl))}
                              className="p-2 rounded-xl border border-border-subtle hover:border-secondary flex flex-col items-center gap-1 text-[11px] cursor-pointer"
                            >
                              <img src={getFileUrl(pro.kycArtisanCardUrl)} alt="Carte Artisan" className="w-full h-16 object-cover rounded-lg" />
                              <span className="font-bold text-text-secondary">Carte CAM 🔍</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-3 pt-3 border-t border-border-subtle">
                        <button
                          type="button"
                          disabled={actionLoadingId === pro.id}
                          onClick={() => handleKycReview(pro.id, 'REJECTED')}
                          className="flex-1 py-2.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          <span>{lang === 'ar' ? 'رفض' : lang === 'fr' ? 'Rejeter' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionLoadingId === pro.id}
                          onClick={() => handleKycReview(pro.id, 'APPROVED')}
                          className="flex-1 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{lang === 'ar' ? 'اعتماد الحرفي' : lang === 'fr' ? 'Valider & Approuver' : 'Validate & Approve'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BARIDIMOB SLIPS */}
          {activeTab === 'slips' && (
            <div>
              {slips.length === 0 ? (
                <div className="p-12 text-center bg-white rounded-3xl border border-border-subtle">
                  <Check className="w-10 h-10 text-secondary mx-auto mb-2" />
                  <p className="text-sm font-bold text-primary">
                    {lang === 'ar' ? 'لا توجد إيصالات بريدي موب مسجلة' : lang === 'fr' ? 'Aucun virement BaridiMob' : 'No BaridiMob receipts registered'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {slips.map((tx) => (
                    <div key={tx.id} className="p-6 rounded-3xl bg-white border border-border-subtle shadow-sm flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h3 className="text-base font-bold text-primary">{tx.pro?.user?.fullName}</h3>
                            <p className="text-xs text-text-tertiary font-mono">{tx.pro?.user?.phoneNumber}</p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            tx.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                            tx.status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                          }`}>
                            {tx.status}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-surface-warm text-xs flex flex-col gap-1.5 mb-4">
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'المبلغ المحول:' : lang === 'fr' ? 'Montant viré :' : 'Transferred Amount:'}</span>
                            <span className="font-bold text-primary font-mono">{tx.amountDzd} DZD</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'النقاط المستحقة:' : lang === 'fr' ? 'Points à créditer :' : 'Credits to Add:'}</span>
                            <span className="font-bold text-secondary font-mono">+{tx.creditsDelta} points</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-text-tertiary">{lang === 'ar' ? 'تاريخ الإرسال:' : lang === 'fr' ? 'Date de soumission :' : 'Submission Date:'}</span>
                            <span className="font-mono text-text-tertiary">{new Date(tx.createdAt).toLocaleString()}</span>
                          </div>
                        </div>

                        {/* Slip Image Thumbnail */}
                        {tx.proofImageUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(getFileUrl(tx.proofImageUrl))}
                            className="w-full p-2 rounded-2xl border border-border-subtle hover:border-secondary flex items-center gap-3 text-xs cursor-pointer"
                          >
                            <img src={getFileUrl(tx.proofImageUrl)} alt="Reçu" className="w-16 h-16 object-cover rounded-xl shrink-0" />
                            <div className="flex flex-col text-left rtl:text-right">
                              <span className="font-bold text-primary flex items-center gap-1">
                                <span>{lang === 'ar' ? 'عرض إيصال بريدي موب' : lang === 'fr' ? 'Voir le reçu BaridiMob' : 'View BaridiMob Slip'}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-secondary" />
                              </span>
                              <span className="text-[11px] text-text-tertiary">
                                {lang === 'ar' ? 'اضغط للتكبير والتحقق من رقم الحساب' : lang === 'fr' ? 'Cliquez pour agrandir et vérifier le RIP' : 'Click to enlarge and verify RIP'}
                              </span>
                            </div>
                          </button>
                        )}
                      </div>

                      {tx.status === 'PENDING' && (
                        <div className="flex items-center gap-3 pt-3 border-t border-border-subtle">
                          <button
                            type="button"
                            disabled={actionLoadingId === tx.id}
                            onClick={() => handleSlipReview(tx.id, 'REJECT')}
                            className="flex-1 py-2.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                          >
                            {lang === 'ar' ? 'رفض' : lang === 'fr' ? 'Rejeter' : 'Reject'}
                          </button>
                          <button
                            type="button"
                            disabled={actionLoadingId === tx.id}
                            onClick={() => handleSlipReview(tx.id, 'APPROVE')}
                            className="flex-1 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                          >
                            {lang === 'ar' ? 'تأكيد وشحن الرصيد' : lang === 'fr' ? 'Valider & Créditer' : 'Validate & Credit'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: WILAYAS & EXPANSION */}
          {activeTab === 'wilayas' && (
            <div className="bg-white rounded-3xl border border-border-subtle overflow-hidden">
              <div className="p-4 bg-surface-warm border-b border-border-subtle flex items-center justify-between text-xs text-text-secondary">
                <span>
                  {lang === 'ar'
                    ? 'قاعدة معمارية: لا يتم كتابة رمز الولاية برمجياً. التفعيل يتم حصرياً عبر العمود is_active في قاعدة البيانات.'
                    : lang === 'fr'
                    ? 'Règle d’architecture : Aucun wilaya_code en dur. L’activation se fait via la colonne is_active.'
                    : 'Architecture invariant: No hardcoded wilaya_code. Activation is controlled strictly by is_active.'}
                </span>
                <span className="font-bold text-primary font-mono">
                  {wilayas.filter((w) => w.isActive).length} / 58 {lang === 'ar' ? 'مفعلة' : lang === 'fr' ? 'Actives' : 'Active'}
                </span>
              </div>
              <div className="divide-y divide-border-subtle max-h-[600px] overflow-y-auto">
                {wilayas.map((w) => (
                  <div key={w.code} className="p-4 flex items-center justify-between text-xs hover:bg-surface-subtle/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-surface-subtle flex items-center justify-center font-mono font-bold text-primary">
                        {String(w.code).padStart(2, '0')}
                      </span>
                      <div>
                        <div className="font-bold text-primary flex items-center gap-2">
                          <span>{formatWilayaName(w, lang)}</span>
                          {lang !== 'ar' && w.nameAr && <span className="text-text-tertiary font-normal">({w.nameAr})</span>}
                          {lang === 'ar' && w.nameFr && <span className="text-text-tertiary font-normal">({w.nameFr})</span>}
                        </div>
                        <span className="text-[11px] text-text-tertiary">
                          {w._count?.communes || 0} {lang === 'ar' ? 'بلدية' : lang === 'fr' ? 'communes' : 'communes'} • {w._count?.proProfiles || 0} {lang === 'ar' ? 'حرفي مسجل' : lang === 'fr' ? 'artisans inscrits' : 'registered pros'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={actionLoadingId === w.code}
                      onClick={() => handleToggleWilaya(w.code)}
                      className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        w.isActive
                          ? 'bg-secondary text-white hover:bg-red-600'
                          : 'bg-surface-subtle text-text-tertiary hover:bg-secondary hover:text-white'
                      }`}
                    >
                      {actionLoadingId === w.code ? (
                        <div className="animate-spin w-3 h-3 border border-current border-t-transparent rounded-full" />
                      ) : (
                        <span>
                          {w.isActive
                            ? (lang === 'ar' ? 'مفعلة (تعطيل)' : lang === 'fr' ? 'Active (Désactiver)' : 'Active (Disable)')
                            : (lang === 'ar' ? 'معطلة (تفعيل)' : lang === 'fr' ? 'Inactive (Activer)' : 'Inactive (Enable)')}
                        </span>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-2xl max-h-[90vh] bg-white rounded-3xl overflow-hidden p-2">
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute top-4 right-4 bg-black/60 text-white rounded-full p-2 hover:bg-black transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={previewImage} alt="Document Agrandie" className="w-full h-auto max-h-[85vh] object-contain rounded-2xl" />
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <AdminDashboardContent />
    </Suspense>
  );
}
