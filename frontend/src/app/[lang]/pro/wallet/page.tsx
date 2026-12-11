'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { translations, Language, resolveLanguage, formatStatus } from '@/lib/translations';
import { fetchBillingPacks, submitBaridiMobSlip, fetchWallet, createChargilyCheckout, uploadFile } from '@/lib/api';
import {
  Wallet,
  Coins,
  CreditCard,
  Upload,
  CheckCircle,
  AlertCircle,
  FileText,
  ShieldCheck,
  Building,
  ArrowRight,
  ArrowLeft,
  Clock,
  ExternalLink,
} from 'lucide-react';

function ProWalletContent() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang];

  const [packs, setPacks] = useState<any[]>([]);
  const [walletData, setWalletData] = useState<any | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(true);

  const [baridiAmount, setBaridiAmount] = useState<number>(2500);
  const [baridiTxRef, setBaridiTxRef] = useState<string>('');
  const [baridiFile, setBaridiFile] = useState<File | null>(null);
  const [submittingSlip, setSubmittingSlip] = useState(false);
  const [slipSuccess, setSlipSuccess] = useState<string | null>(null);
  const [slipError, setSlipError] = useState<string | null>(null);

  const [chargilyLoadingPackId, setChargilyLoadingPackId] = useState<string | null>(null);
  const [chargilyError, setChargilyError] = useState<string | null>(null);

  const loadWallet = () => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      setLoadingWallet(true);
      fetchWallet(token)
        .then((data) => setWalletData(data))
        .catch((err) => console.error('Failed to load wallet:', err))
        .finally(() => setLoadingWallet(false));
    } else {
      setLoadingWallet(false);
    }
  };

  useEffect(() => {
    loadWallet();

    fetchBillingPacks().then((data) => {
      if (Array.isArray(data) && data.length > 0) {
        setPacks(data);
      } else {
        setPacks([
          {
            id: 'starter_50',
            name: lang === 'ar' ? 'باقة البداية (Starter)' : lang === 'fr' ? 'Pack Débutant' : 'Starter Pack',
            credits: 50,
            priceDzd: 750,
            leadsEstimate: t.packStarterEstimate,
          },
          {
            id: 'standard_120',
            name: lang === 'ar' ? 'باقة الحرفي النشط (Standard)' : lang === 'fr' ? 'Pack Pro Artisan' : 'Standard Pro Pack',
            credits: 120,
            priceDzd: 1500,
            leadsEstimate: t.packStandardEstimate,
            recommended: true,
          },
          {
            id: 'master_300',
            name: lang === 'ar' ? 'باقة المؤسسات (Master)' : lang === 'fr' ? 'Pack Master' : 'Master Enterprise Pack',
            credits: 300,
            priceDzd: 3000,
            leadsEstimate: t.packMasterEstimate,
          },
        ]);
      }
    });
  }, [lang]);

  const handleBaridiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSlipError(null);
    setSlipSuccess(null);

    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setSlipError(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : lang === 'fr' ? 'Veuillez vous connecter d’abord' : 'Please log in first');
      return;
    }

    if (!baridiFile) {
      setSlipError(lang === 'ar' ? 'يرجى اختيار صورة الوصل' : lang === 'fr' ? 'Veuillez sélectionner le fichier du reçu' : 'Please select receipt image');
      return;
    }

    setSubmittingSlip(true);

    try {
      // 1. Upload receipt slip file
      const uploadRes = await uploadFile(baridiFile, 'document');

      // 2. Submit transaction with returned proofImageUrl
      await submitBaridiMobSlip(
        {
          amountDzd: Number(baridiAmount),
          proofImageUrl: uploadRes.url,
          notes: baridiTxRef ? `Réf: ${baridiTxRef}` : undefined,
        },
        token,
      );

      setSlipSuccess(
        lang === 'ar'
          ? 'تم استلام وصل بريدي موب بنجاح! سيتم التحقق وشحن رصيدك خلال أقل من 15 دقيقة.'
          : lang === 'fr'
          ? 'Reçu BaridiMob transmis avec succès ! Vos crédits seront ajoutés sous 15 minutes.'
          : 'BaridiMob receipt submitted successfully! Credits will be added within 15 minutes.'
      );
      setBaridiTxRef('');
      setBaridiFile(null);
      loadWallet();
    } catch (err: any) {
      setSlipError(err.message || (lang === 'ar' ? 'خطأ في إرسال الوصل' : lang === 'fr' ? 'Erreur lors de l’envoi du reçu' : 'Error submitting receipt'));
    } finally {
      setSubmittingSlip(false);
    }
  };

  const handleChargilyPay = async (pack: any) => {
    setChargilyError(null);
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setChargilyError(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً لشحن الرصيد' : lang === 'fr' ? 'Veuillez vous connecter pour recharger' : 'Please log in to recharge');
      return;
    }

    setChargilyLoadingPackId(pack.id);
    try {
      const res = await createChargilyCheckout(pack.id, token);
      if (res?.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      } else {
        throw new Error('No checkout URL received from gateway');
      }
    } catch (err: any) {
      setChargilyError(err.message || (lang === 'ar' ? 'خطأ في تهيئة Chargily Pay' : lang === 'fr' ? 'Erreur lors de l’initialisation de Chargily Pay' : 'Error initializing Chargily Pay'));
    } finally {
      setChargilyLoadingPackId(null);
    }
  };

  const currentBalance = walletData?.walletBalanceCredits ?? 90;
  const transactions = walletData?.recentTransactions || [];

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-10">
      {/* Page Title & Balance */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-primary">
            {lang === 'ar' ? 'محفظة نقاط الحرفي (Credit Wallet)' : lang === 'fr' ? 'Portefeuille de Crédits Pro' : 'Pro Credit Wallet'}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            {lang === 'ar'
              ? 'اشحن نقاطك لإرسال عروض الأسعار على طلبات الزبائن (10 نقاط لكل عرض).'
              : lang === 'fr'
              ? 'Rechargez vos crédits pour postuler aux leads clients (10 crédits par devis).'
              : 'Recharge credits to bid on customer requests (10 credits per quote).'}
          </p>
        </div>

        {/* Balance Badge */}
        <div className="px-5 py-3 rounded-2xl bg-surface-tint-teal border border-secondary-container flex items-center gap-3">
          <Coins className="w-6 h-6 text-secondary shrink-0" />
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-text-tertiary uppercase">
              {lang === 'ar' ? 'الرصيد المتاح' : lang === 'fr' ? 'Solde Actuel' : 'Current Balance'}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-secondary font-mono">
                {loadingWallet ? '...' : currentBalance}
              </span>
              <span className="text-xs font-bold text-secondary">{t.points}</span>
            </div>
          </div>
        </div>
      </div>

      {chargilyError && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{chargilyError}</span>
        </div>
      )}

      {/* SECTION 1: CHARGILY PAY V2 (Instant Edahabia & CIB) */}
      <section className="mb-12">
        <div className="flex items-center gap-2 mb-2">
          <CreditCard className="w-5 h-5 text-secondary" />
          <h2 className="text-lg font-bold text-primary">
            {t.rechargePacksTitle}
          </h2>
        </div>
        <p className="text-xs text-text-secondary mb-6">
          {lang === 'ar'
            ? 'شحن فوري وتلقائي عبر البطاقة الذهبية أو بطاقة CIB بواسطة بوابة Chargily Pay v2 المعتمدة رسمياً.'
            : lang === 'fr'
            ? 'Recharge instantanée sécurisée via carte Edahabia ou CIB (Passerelle Chargily Pay v2).'
            : 'Instant automatic recharge via Carte Edahabia or CIB via officially approved Chargily Pay v2.'}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {packs.map((pack) => {
            const isLoading = chargilyLoadingPackId === pack.id;
            return (
              <div
                key={pack.id}
                className={`p-6 rounded-3xl bg-white border flex flex-col justify-between transition-all relative ${
                  pack.recommended
                    ? 'border-secondary shadow-lg ring-2 ring-secondary/20'
                    : 'border-border-subtle shadow-sm hover:shadow-md'
                }`}
              >
                {pack.recommended && (
                  <span className="absolute -top-3 right-6 rtl:left-6 rtl:right-auto px-3 py-1 rounded-full bg-secondary text-white text-[11px] font-bold shadow-xs">
                    {lang === 'ar' ? 'الأكثر طلباً' : lang === 'fr' ? 'Recommandé' : 'Recommended'}
                  </span>
                )}

                <div>
                  <h3 className="text-base font-bold text-primary">{pack.name}</h3>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-black text-primary">{pack.priceDzd}</span>
                    <span className="text-xs font-bold text-text-secondary">{t.dzdCurrency}</span>
                  </div>
                  <p className="mt-2 text-sm font-extrabold text-secondary">
                    {pack.credits} {t.points}
                  </p>
                  <p className="mt-1 text-xs text-text-tertiary">
                    {pack.leadsEstimate}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleChargilyPay(pack)}
                  className={`mt-6 w-full py-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    pack.recommended
                      ? 'bg-secondary hover:bg-brand-emerald text-white shadow-sm'
                      : 'bg-primary-container hover:bg-brand-emerald text-white'
                  }`}
                >
                  {isLoading ? (
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <span>{lang === 'ar' ? 'شراء بالذهبية / CIB' : lang === 'fr' ? 'Acheter (Edahabia / CIB)' : 'Pay with Edahabia / CIB'}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: BARIDIMOB SLIP UPLOAD (Offline Receipt Workflow) */}
      <section className="p-6 md:p-8 rounded-3xl bg-surface-warm border border-border-subtle mb-12">
        <div className="flex items-center gap-2 mb-3">
          <Building className="w-5 h-5 text-secondary" />
          <h2 className="text-lg font-bold text-primary">
            {t.baridimobTitle}
          </h2>
        </div>
        <p className="text-xs text-text-secondary leading-relaxed mb-6">
          {lang === 'ar'
            ? 'إذا لم تكن تمتلك بطاقة ذهبية، يمكنك إرسال المبلغ عبر تطبيق بريدي موب (BaridiMob) إلى حساب الشركة، ثم رفع صورة الوصل هنا لتفعيل رصيدك يدوياً.'
            : lang === 'fr'
            ? 'Si vous ne disposez pas de carte Edahabia, effectuez un virement BaridiMob et téléversez votre reçu ci-dessous.'
            : 'If you do not have an Edahabia card, send a BaridiMob transfer and upload your receipt below to recharge manually.'}
        </p>

        {/* Bank / CCP Account Info */}
        <div className="p-4 rounded-2xl bg-white border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex flex-col gap-1 text-xs">
            <span className="text-text-tertiary">{lang === 'ar' ? 'اسم الحساب:' : lang === 'fr' ? 'Titulaire :' : 'Account Holder:'}</span>
            <span className="font-bold text-primary">SARL EQDILI SERVICES</span>
          </div>
          <div className="flex flex-col gap-1 text-xs" dir="ltr">
            <span className="text-text-tertiary">RIP BaridiMob:</span>
            <span className="font-mono font-bold text-primary">00799999002134567825</span>
          </div>
          <div className="flex flex-col gap-1 text-xs" dir="ltr">
            <span className="text-text-tertiary">CCP:</span>
            <span className="font-mono font-bold text-primary">
              {lang === 'ar' ? '0021345678 مفتاح 25' : '0021345678 Clé 25'}
            </span>
          </div>
        </div>

        {slipSuccess && (
          <div className="mb-6 p-4 rounded-2xl bg-green-50 text-green-700 text-xs border border-green-200 flex items-center gap-3">
            <CheckCircle className="w-5 h-5 shrink-0" />
            <span>{slipSuccess}</span>
          </div>
        )}

        {slipError && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{slipError}</span>
          </div>
        )}

        {/* Slip upload form */}
        <form onSubmit={handleBaridiSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1">
              {lang === 'ar' ? 'المبلغ المحول (دج)' : lang === 'fr' ? 'Montant viré (DZD)' : 'Transferred Amount (DZD)'}
            </label>
            <input
              type="number"
              required
              min={500}
              step={500}
              value={baridiAmount}
              onChange={(e) => setBaridiAmount(Number(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm font-bold bg-white focus:outline-none focus:border-secondary"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-text-secondary mb-1">
              {lang === 'ar' ? 'رقم المعاملة / Référence' : lang === 'fr' ? 'N° de Transaction' : 'Transaction Ref / Number'}
            </label>
            <input
              type="text"
              value={baridiTxRef}
              onChange={(e) => setBaridiTxRef(e.target.value)}
              placeholder="Ex: 240508-BM-98213"
              className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm bg-white focus:outline-none focus:border-secondary"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-text-secondary mb-1">
              {lang === 'ar' ? 'صورة وصل التحويل (Capture d’écran)' : lang === 'fr' ? 'Capture d’écran du reçu' : 'Transfer Receipt Screenshot'}
            </label>
            <div className="p-4 rounded-2xl border-2 border-dashed border-border-strong bg-white hover:bg-surface-subtle transition-all text-center cursor-pointer relative">
              <input
                type="file"
                required
                accept="image/*,application/pdf"
                onChange={(e) => setBaridiFile(e.target.files?.[0] || null)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <Upload className="w-6 h-6 text-text-tertiary mx-auto mb-2" />
              <p className="text-xs font-semibold text-text-primary">
                {baridiFile ? baridiFile.name : lang === 'ar' ? 'اضغط لرفع صورة الوصل أو PDF' : lang === 'fr' ? 'Cliquez pour téléverser le reçu (JPG, PNG, PDF)' : 'Click to upload receipt (JPG, PNG, PDF)'}
              </p>
            </div>
          </div>

          <div className="sm:col-span-2 mt-2">
            <button
              type="submit"
              disabled={submittingSlip}
              className="w-full py-3.5 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <span>{submittingSlip ? t.submitting : lang === 'ar' ? 'إرسال الوصل للتحقق' : lang === 'fr' ? 'Envoyer le reçu pour validation' : 'Submit Receipt for Verification'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* SECTION 3: TRANSACTION HISTORY */}
      {transactions.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-primary mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-secondary" />
            <span>{lang === 'ar' ? 'سجل المعاملات الأخيرة' : lang === 'fr' ? 'Historique des transactions' : 'Recent Transactions'}</span>
          </h2>
          <div className="bg-white rounded-3xl border border-border-subtle overflow-hidden">
            <div className="divide-y divide-border-subtle">
              {transactions.map((tx: any) => (
                <div key={tx.id} className="p-4 flex items-center justify-between text-xs">
                  <div className="flex flex-col gap-1">
                    <span className="font-bold text-primary">
                      {tx.type === 'WALLET_RECHARGE' ? (lang === 'ar' ? 'شحن رصيد' : lang === 'fr' ? 'Recharge de crédits' : 'Wallet Recharge') : tx.type}
                    </span>
                    <span className="text-text-tertiary font-mono text-[11px]">
                      {new Date(tx.createdAt).toLocaleDateString()} - {tx.paymentGateway || 'CHARGILY'}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`font-mono font-bold ${tx.creditsDelta > 0 ? 'text-secondary' : 'text-red-500'}`}>
                      {tx.creditsDelta > 0 ? `+${tx.creditsDelta}` : tx.creditsDelta} {t.points}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tx.status === 'COMPLETED' ? 'bg-green-100 text-green-700' :
                      tx.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {formatStatus(tx.status, lang)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function WalletLoadingFallback() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const lang = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  return (
    <div className="py-24 text-center text-sm font-semibold text-text-secondary flex items-center justify-center gap-2">
      <div className="w-5 h-5 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
      <span>{t.loading}</span>
    </div>
  );
}

export default function ProWalletPage() {
  return (
    <Suspense fallback={<WalletLoadingFallback />}>
      <ProWalletContent />
    </Suspense>
  );
}
