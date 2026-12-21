'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { translations, Language, resolveLanguage, formatStatus } from '@/lib/translations';
import {
  fetchBillingPacks,
  submitBaridiMobSlip,
  fetchWallet,
  createChargilyCheckout,
  confirmSandboxCheckout,
  uploadFile,
  getFileUrl,
  clearAuthSession,
} from '@/lib/api';
import {
  BillingPack,
  WalletData,
  WalletTransaction,
  getErrorMessage,
  getErrorStatus,
} from '@/lib/types';
import ProShell from '@/components/ProShell';

function ProWalletContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const checkoutStatus = searchParams?.get('status');
  const checkoutIdParam = searchParams?.get('checkout_id');

  const configuredRip = process.env.NEXT_PUBLIC_BARIDIMOB_RIP?.replace(/\D/g, '') || '';
  const hasBaridimobAccount = configuredRip.length === 20;
  const formattedRip = hasBaridimobAccount
    ? `${configuredRip.slice(0, 8)} ${configuredRip.slice(8, 18)} ${configuredRip.slice(18)}`
    : '';

  const [packs, setPacks] = useState<BillingPack[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string>('standard_120');
  const [paymentMethod, setPaymentMethod] = useState<'edahabia' | 'cib'>('edahabia');
  const [walletData, setWalletData] = useState<WalletData | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(true);

  const [baridiAmount, setBaridiAmount] = useState<number>(1500);
  const [baridiTxRef, setBaridiTxRef] = useState<string>('');
  const [baridiFile, setBaridiFile] = useState<File | null>(null);
  const [submittingSlip, setSubmittingSlip] = useState(false);
  const [slipSuccess, setSlipSuccess] = useState<string | null>(null);
  const [slipError, setSlipError] = useState<string | null>(null);

  const [chargilyLoading, setChargilyLoading] = useState(false);
  const [chargilyError, setChargilyError] = useState<string | null>(null);
  const [sandboxConfirming, setSandboxConfirming] = useState(false);
  const [sandboxConfirmed, setSandboxConfirmed] = useState(false);
  const [copiedRip, setCopiedRip] = useState(false);

  const fetchWalletData = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      fetchWallet(token)
        .then((data: WalletData) => setWalletData(data))
        .catch((err: unknown) => {
          if (getErrorStatus(err) === 401) {
            clearAuthSession();
            router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/pro/wallet`)}`);
          } else {
            setWalletData({ walletBalanceCredits: 0, transactions: [] });
          }
        })
        .finally(() => setLoadingWallet(false));
    } else {
      queueMicrotask(() => setLoadingWallet(false));
    }
  }, [lang, router]);

  const loadWallet = useCallback(() => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      setLoadingWallet(true);
    }
    fetchWalletData();
  }, [fetchWalletData]);

  useEffect(() => {
    fetchWalletData();
    fetchBillingPacks().then((data: BillingPack[]) => {
      if (Array.isArray(data) && data.length > 0) {
        setPacks(data);
        setSelectedPackId(data[1]?.id || data[0].id);
        setBaridiAmount(data[1]?.priceDzd || data[0].priceDzd || 1500);
      } else {
        const defaults: BillingPack[] = [
          { id: 'starter_50', credits: 50, priceDzd: 750 },
          { id: 'standard_120', credits: 120, priceDzd: 1500, recommended: true },
          { id: 'master_300', credits: 300, priceDzd: 3000 },
        ];
        setPacks(defaults);
        setSelectedPackId('standard_120');
      }
    });
  }, [fetchWalletData]);

  const selectedPack = packs.find((p) => p.id === selectedPackId) || packs[0];

  const handleBaridiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSlipError(null);
    setSlipSuccess(null);

    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setSlipError(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : 'Login required');
      return;
    }
    if (!baridiFile) {
      setSlipError(lang === 'ar' ? 'يرجى اختيار صورة الوصل' : 'Please select receipt file');
      return;
    }
    if (!hasBaridimobAccount) {
      setSlipError(
        lang === 'ar'
          ? 'التحويل عبر بريدي موب غير متاح حالياً. يرجى التواصل مع الدعم.'
          : lang === 'fr'
          ? 'Le transfert BaridiMob est momentanément indisponible. Contactez le support.'
          : 'BaridiMob transfer is unavailable right now. Please contact support.'
      );
      return;
    }

    const matchedPack = packs.find((p) => Number(p.priceDzd) === Number(baridiAmount));
    if (!matchedPack) {
      setSlipError(
        lang === 'ar'
          ? 'يرجى اختيار إحدى باقات الرصيد المتاحة.'
          : lang === 'fr'
          ? 'Veuillez choisir l’un des packs de crédits disponibles.'
          : 'Choose one of the available credit packs.'
      );
      return;
    }

    setSubmittingSlip(true);
    try {
      const uploadRes = await uploadFile(baridiFile, 'document', token);
      await submitBaridiMobSlip(
        {
          packId: matchedPack.id,
          amountDzd: Number(baridiAmount),
          proofImageUrl: uploadRes.url,
          notes: baridiTxRef ? `Réf: ${baridiTxRef}` : undefined,
        },
        token
      );
      setSlipSuccess(
        lang === 'ar'
          ? 'تم استلام وصل بريدي موب بنجاح! سيتم التحقق وشحن رصيدك في أقرب وقت.'
          : lang === 'fr'
          ? 'Reçu BaridiMob transmis avec succès !'
          : 'BaridiMob receipt submitted successfully! Credits will be added after verification.'
      );
      setBaridiTxRef('');
      setBaridiFile(null);
      loadWallet();
    } catch (err: unknown) {
      setSlipError(getErrorMessage(err, lang === 'ar' ? 'خطأ في إرسال الوصل' : lang === 'fr' ? 'Erreur lors de l’envoi du reçu' : 'Error submitting slip'));
    } finally {
      setSubmittingSlip(false);
    }
  };

  const handleChargilyPay = async () => {
    if (!selectedPack) return;
    setChargilyError(null);
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setChargilyError(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : lang === 'fr' ? 'Connexion requise' : 'Login required');
      return;
    }

    setChargilyLoading(true);
    try {
      const res = await createChargilyCheckout(selectedPack.id, token, paymentMethod, lang);
      if (res?.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      } else {
        throw new Error(
          lang === 'ar'
            ? 'تعذر استلام رابط الدفع من البوابة'
            : lang === 'fr'
            ? 'Aucun lien de paiement reçu'
            : 'No checkout URL received from gateway'
        );
      }
    } catch (err: unknown) {
      setChargilyError(
        getErrorMessage(
          err,
          lang === 'ar'
            ? 'تعذر تهيئة الدفع عبر Chargily'
            : lang === 'fr'
            ? 'Erreur lors de l’initialisation Chargily'
            : 'Chargily checkout error',
        )
      );
    } finally {
      setChargilyLoading(false);
    }
  };

  const copyRip = () => {
    if (!hasBaridimobAccount) return;
    navigator.clipboard?.writeText(configuredRip);
    setCopiedRip(true);
    setTimeout(() => setCopiedRip(false), 2000);
  };

  const formatTxLabel = (tx: WalletTransaction) => {
    if (tx.type === 'LEAD_FEE') {
      return lang === 'ar' ? 'رسوم تقديم عرض سعر' : lang === 'fr' ? 'Frais d’envoi de devis' : 'Quote Lead Fee';
    }
    if (tx.paymentGateway === 'PROMO_BONUS') {
      return lang === 'ar' ? 'مكافأة الترحيب' : lang === 'fr' ? 'Bonus de bienvenue' : 'Welcome Bonus';
    }
    if (tx.paymentGateway === 'CHARGILY_EDAHABIA') {
      return lang === 'ar' ? 'شحن عبر Chargily (الذهبية)' : lang === 'fr' ? 'Recharge Chargily (Edahabia)' : 'Chargily Recharge (Edahabia)';
    }
    if (tx.paymentGateway === 'CHARGILY_CIB') {
      return lang === 'ar' ? 'شحن عبر Chargily (CIB)' : lang === 'fr' ? 'Recharge Chargily (CIB)' : 'Chargily Recharge (CIB)';
    }
    if (tx.paymentGateway === 'BARIDIMOB_OFFLINE') {
      return lang === 'ar' ? 'تحويل بريدي موب' : lang === 'fr' ? 'Virement BaridiMob' : 'BaridiMob Transfer';
    }
    return tx.notes || tx.type;
  };

  const balanceCredits = walletData?.walletBalanceCredits ?? 0;
  const transactions = Array.isArray(walletData?.transactions) ? walletData.transactions : [];
  const approxQuotes = Math.floor(balanceCredits / 10);

  return (
    <ProShell lang={lang} activeNav="wallet" creditsOverride={loadingWallet ? undefined : balanceCredits}>
      <div className="space-y-8">
        {checkoutStatus && (
          <div
            className={`rounded-xl p-4 border text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2.5 ${
              checkoutStatus === 'failed'
                ? 'bg-error-container text-on-error-container border-error/20'
                : 'bg-surface-tint-teal text-secondary border-secondary/25'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px]">
                {checkoutStatus === 'failed' ? 'error' : sandboxConfirmed ? 'check_circle' : 'schedule'}
              </span>
              <span>
                {sandboxConfirmed
                  ? lang === 'ar'
                    ? 'تم تأكيد عملية الشحن التجريبية وتحديث رصيدك.'
                    : lang === 'fr'
                    ? 'Recharge Sandbox confirmée et solde mis à jour.'
                    : 'Sandbox recharge confirmed and wallet updated.'
                  : checkoutStatus === 'success'
                  ? lang === 'ar'
                    ? 'تم استلام العودة من Chargily. جارٍ التحقق من الرصيد عبر الخادم — سيظهر التحديث في سجل المعاملات عند تأكيد الدفع.'
                    : lang === 'fr'
                    ? 'Retour de Chargily reçu. Vérification auprès du serveur — le solde ne s’actualise qu’après confirmation du webhook.'
                    : 'Returned from Chargily. Verifying with the server — credits appear only after webhook confirmation.'
                  : checkoutStatus === 'sandbox_ready'
                  ? lang === 'ar'
                    ? 'تمت تهيئة جلسة Chargily التجريبية (Sandbox).'
                    : lang === 'fr'
                    ? 'Session Chargily initialisée en mode Sandbox de test.'
                    : 'Chargily checkout initialized in test Sandbox mode.'
                  : lang === 'ar'
                  ? 'لم تكتمل عملية الدفع عبر Chargily. يمكنك المحاولة مجدداً.'
                  : lang === 'fr'
                  ? 'Le paiement Chargily a été annulé ou a échoué.'
                  : 'Chargily payment was cancelled or failed. Please try again.'}
              </span>
            </div>
            {checkoutStatus === 'sandbox_ready' &&
              checkoutIdParam &&
              checkoutIdParam.startsWith('mock_chk_') &&
              !sandboxConfirmed && (
                <button
                  type="button"
                  disabled={sandboxConfirming}
                  onClick={async () => {
                    const token = localStorage.getItem('eqdili_token');
                    if (!token) return;
                    setSandboxConfirming(true);
                    setChargilyError(null);
                    try {
                      await confirmSandboxCheckout(checkoutIdParam, token);
                      setSandboxConfirmed(true);
                      loadWallet();
                    } catch (err: unknown) {
                      setChargilyError(getErrorMessage(err, 'Sandbox confirmation failed'));
                    } finally {
                      setSandboxConfirming(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary text-xs font-bold hover:opacity-90 disabled:opacity-60"
                >
                  {sandboxConfirming
                    ? '...'
                    : lang === 'ar'
                    ? 'تأكيد الدفع التجريبي'
                    : lang === 'fr'
                    ? 'Simuler paiement réussi'
                    : 'Confirm Sandbox Payment'}
                </button>
              )}
          </div>
        )}
        {/* 1. Page Header & Plain Pricing Explanation (Stitch 14) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-primary">
              {lang === 'ar' ? 'محفظة النقاط' : t.walletBalance}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary bg-surface-tint-teal px-3 py-1.5 rounded-full self-start">
              <span className="material-symbols-outlined text-[18px]">shield</span>
              <span>
                {lang === 'ar'
                  ? 'شفافية كاملة بدون عمولات'
                  : lang === 'fr'
                  ? '0 % de commission sur le paiement en espèces'
                  : 'Zero commission on cash payments'}
              </span>
            </span>
          </div>

          <div className="bg-surface-canvas border border-border-subtle rounded-xl p-4 sm:p-5 flex items-start gap-3 shadow-sm">
            <div className="w-10 h-10 rounded-lg bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined">info</span>
            </div>
            <p className="text-sm sm:text-base text-text-primary leading-relaxed">
              {lang === 'ar'
                ? 'تدفع فقط مقابل إرسال عروض الأسعار للزبائن باستخدام النقاط. منصة اقضيلي لا تأخذ أي نسبة أو عمولة من المبالغ المدفوعة نقداً عند التصليح.'
                : lang === 'fr'
                ? 'Vous payez uniquement pour envoyer vos devis aux clients. Eqdili ne prend aucune commission sur vos interventions payées en espèces.'
                : 'You only pay to send quotes to customers. Eqdili takes no commission on cash payments for your jobs.'}
            </p>
          </div>
        </section>

        {/* 2. Current Balance & Low Balance Notice */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5" id="balance-section">
          <div className="lg:col-span-7 bg-primary-container text-on-primary rounded-xl p-6 flex flex-col justify-between gap-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-primary-fixed">
                  {lang === 'ar' ? 'الرصيد الحالي المتاح' : lang === 'fr' ? 'Solde disponible' : 'Available balance'}
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-on-primary">
                    {loadingWallet ? '...' : balanceCredits}
                  </span>
                  <span className="text-base font-semibold text-primary-fixed">{t.points}</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-on-primary/10 flex items-center justify-center text-secondary-fixed">
                <span className="material-symbols-outlined text-[28px]">account_balance_wallet</span>
              </div>
            </div>

            <div className="pt-4 border-t border-on-primary/15 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-primary-fixed">
                <span className="material-symbols-outlined text-[20px] text-secondary-fixed">bolt</span>
                <span>
                  {lang === 'ar'
                    ? `يكفي لإرسال حوالي ${approxQuotes} عرض سعر جديد`
                    : lang === 'fr'
                    ? `Suffisant pour environ ${approxQuotes} devis`
                    : `Enough for about ${approxQuotes} quotes`}
                </span>
              </div>
              <span className="text-[11px] font-semibold bg-on-primary/15 text-on-primary px-3 py-1 rounded-full">
                {lang === 'ar'
                  ? '10 نقاط / عرض متوسط'
                  : lang === 'fr'
                  ? '10 crédits / devis moyen'
                  : '10 credits / average quote'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-surface-warm border border-border-subtle rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-bg text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined">notifications_paused</span>
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-text-primary">
                  {balanceCredits < 20
                    ? lang === 'ar'
                      ? 'رصيدك منخفض'
                      : lang === 'fr'
                      ? 'Solde faible'
                      : 'Low balance'
                    : lang === 'ar'
                    ? 'حالة التنبيه الهادئ'
                    : lang === 'fr'
                    ? 'État du solde'
                    : 'Balance status'}
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {balanceCredits < 20
                    ? lang === 'ar'
                      ? 'رصيدك الحالي أقل من 20 نقطة. اشحن رصيدك لتواصل إرسال العروض.'
                      : lang === 'fr'
                      ? 'Votre solde est inférieur à 20 points. Rechargez à tout moment.'
                      : 'Your balance is below 20 credits. Recharge whenever you need.'
                    : lang === 'ar'
                    ? 'رصيدك جاهز لتقديم العروض. نعلمك هنا بهدوء إذا انخفض عن 20 نقطة.'
                    : lang === 'fr'
                    ? 'Votre solde est prêt. Nous vous préviendrons ici s’il passe sous 20 points.'
                    : 'Your balance is ready. We will notify you here if it falls below 20 credits.'}
                </p>
              </div>
            </div>
            <a
              href="#recharge-section"
              className="min-h-[40px] inline-flex items-center justify-end gap-1 text-xs font-bold text-secondary hover:text-brand-emerald"
            >
              <span>{lang === 'ar' ? 'شحن الآن' : lang === 'fr' ? 'Recharger' : 'Recharge now'}</span>
              <span className="material-symbols-outlined text-[18px]">
                {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
              </span>
            </a>
          </div>
        </section>

        {/* 3. Recharge Amount Cards & Payment Channels */}
        <section className="space-y-5" id="recharge-section">
          <div>
            <h2 className="text-xl font-bold text-primary">
              {lang === 'ar' ? 'شحن رصيد النقاط' : t.rechargeWallet}
            </h2>
            <p className="text-sm text-text-secondary mt-0.5">
              {lang === 'ar'
                ? 'اختر الباقة المناسبة ثم أكمل الدفع عبر القناة التي تفضلها.'
                : lang === 'fr'
                ? 'Choisissez un pack puis complétez le paiement via votre méthode préférée.'
                : 'Choose a pack, then pay with your preferred method.'}
            </p>
          </div>

          <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {packs.map((pack) => {
              const selected = selectedPack?.id === pack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    setSelectedPackId(pack.id);
                    setBaridiAmount(pack.priceDzd);
                  }}
                  className={`min-h-[64px] text-start rounded-xl p-4 flex items-center justify-between transition-all cursor-pointer ${
                    selected
                      ? 'bg-surface-tint-teal border-2 border-secondary'
                      : 'bg-surface-canvas border border-border-subtle hover:border-secondary'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-lg font-bold text-primary">
                        {pack.credits} {t.points}
                      </p>
                      {pack.recommended && (
                        <span className="text-[11px] font-semibold bg-secondary text-on-secondary px-2 py-0.5 rounded-full">
                          {lang === 'ar' ? 'الأكثر طلباً' : lang === 'fr' ? 'Populaire' : 'Popular'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-text-secondary mt-0.5">
                      {Number(pack.priceDzd).toLocaleString()} {lang === 'ar' ? 'دج' : 'DZD'}
                    </p>
                  </div>
                  <span
                    className={`material-symbols-outlined ${
                      selected ? 'text-secondary' : 'text-border-strong'
                    }`}
                    style={selected ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  >
                    {selected ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Two Payment Channels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Channel A: Chargily Pay */}
            <div className="bg-surface-canvas border border-border-subtle rounded-xl p-6 flex flex-col justify-between gap-5 shadow-sm">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined">credit_card</span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-primary">
                        {lang === 'ar' ? 'Chargily (البطاقة الذهبية / CIB)' : t.chargilyTitle}
                      </h3>
                      <p className="text-xs font-medium text-secondary">
                        {lang === 'ar'
                          ? 'شحن فوري وآمن'
                          : lang === 'fr'
                          ? 'Crédit instantané'
                          : 'Fast and secure recharge'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold bg-secondary-container/50 text-on-secondary-fixed-variant px-2.5 py-1 rounded-full">
                    {lang === 'ar' ? 'فوري' : lang === 'fr' ? 'Instantané' : 'Instant'}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {lang === 'ar'
                    ? 'تُضاف النقاط فورياً بعد إتمام الدفع عبر بوابة Chargily الرسمية.'
                    : lang === 'fr'
                    ? 'Vos points sont crédités immédiatement après paiement via Chargily Pay.'
                    : 'Credits are added instantly after completing payment via Chargily Pay.'}
                </p>

                {/* Payment Method Selector (Edahabia / CIB) */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-text-secondary">
                    {lang === 'ar' ? 'اختر وسيلة الدفع' : lang === 'fr' ? 'Moyen de paiement' : 'Payment Method'}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5" role="radiogroup">
                    {[
                      {
                        value: 'edahabia' as const,
                        label: lang === 'ar'
                          ? 'البطاقة الذهبية'
                          : lang === 'fr'
                          ? 'Carte Edahabia'
                          : 'Edahabia Card',
                      },
                      {
                        value: 'cib' as const,
                        label: lang === 'ar' ? 'بطاقة CIB' : lang === 'fr' ? 'Carte CIB' : 'CIB Card',
                      },
                    ].map((opt) => {
                      const active = paymentMethod === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPaymentMethod(opt.value)}
                          className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'border-secondary bg-surface-tint-teal text-primary'
                              : 'border-border-subtle bg-surface-warm text-text-secondary hover:border-secondary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedPack && (
                  <div className="bg-surface-warm rounded-lg p-3.5 border border-border-subtle flex items-center justify-between">
                    <span className="text-xs text-text-secondary">
                      {lang === 'ar' ? 'المبلغ المختار:' : lang === 'fr' ? 'Pack sélectionné :' : 'Selected Pack:'}
                    </span>
                    <span className="text-sm font-bold text-primary">
                      {selectedPack.credits} {t.points} — {Number(selectedPack.priceDzd).toLocaleString()} {lang === 'ar' ? 'دج' : 'DZD'}
                    </span>
                  </div>
                )}

                {chargilyError && (
                  <p className="text-xs font-semibold text-error">{chargilyError}</p>
                )}
              </div>

              <button
                type="button"
                disabled={chargilyLoading || !selectedPack}
                onClick={handleChargilyPay}
                className="min-h-[48px] w-full bg-primary-container hover:bg-brand-emerald text-on-primary rounded-lg px-5 text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {chargilyLoading
                    ? t.loading
                    : lang === 'ar'
                    ? 'الدفع عبر Chargily'
                    : lang === 'fr'
                    ? 'Payer via Chargily'
                    : 'Pay via Chargily'}
                </span>
                <span className="material-symbols-outlined text-[20px]">
                  {lang === 'ar' ? 'arrow_back' : 'arrow_forward'}
                </span>
              </button>
            </div>

            {/* Channel B: BaridiMob */}
            <form
              onSubmit={handleBaridiSubmit}
              className="bg-surface-canvas border border-border-subtle rounded-xl p-6 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg bg-amber-bg/60 text-on-tertiary-fixed-variant flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined">smartphone</span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-primary">
                        {lang === 'ar' ? 'BaridiMob (بريدي موب)' : t.baridimobTitle}
                      </h3>
                      <p className="text-xs text-text-secondary">
                        {lang === 'ar'
                          ? 'تحويل بريدي مع رفع الوصل'
                          : lang === 'fr'
                          ? 'Virement RIP avec reçu'
                          : 'Bank transfer with receipt upload'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold bg-amber-bg text-on-tertiary-fixed-variant px-2.5 py-1 rounded-full">
                    {lang === 'ar' ? 'مراجعة يدوية' : lang === 'fr' ? 'Manuel' : 'Manual review'}
                  </span>
                </div>

                {/* Copyable RIP */}
                <div className="bg-surface-warm rounded-lg p-3 border border-border-subtle flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-text-secondary">
                      {lang === 'ar' ? 'رقم الحساب البريدي (RIP)' : lang === 'fr' ? 'Numéro RIP' : 'RIP Account Number'}
                    </p>
                    {hasBaridimobAccount ? (
                      <p className="text-sm font-bold text-primary tracking-wide truncate" dir="ltr">
                        {formattedRip}
                      </p>
                    ) : (
                      <p className="text-xs font-medium text-text-secondary">
                        {lang === 'ar'
                          ? 'تعليمات التحويل غير متاحة حالياً.'
                          : lang === 'fr'
                          ? 'Coordonnées de transfert indisponibles pour le moment.'
                          : 'Transfer details are not available right now.'}
                      </p>
                    )}
                  </div>
                  {hasBaridimobAccount && (
                    <button
                      type="button"
                      onClick={copyRip}
                      className="min-h-[40px] px-3 rounded-lg bg-surface-canvas border border-border-subtle text-primary text-xs font-semibold hover:bg-surface-subtle flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">content_copy</span>
                      <span>
                        {copiedRip
                          ? lang === 'ar'
                            ? 'تم النسخ'
                            : lang === 'fr'
                            ? 'Copié'
                            : 'Copied'
                          : lang === 'ar'
                          ? 'نسخ'
                          : lang === 'fr'
                          ? 'Copier'
                          : 'Copy'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {t.transferredAmount}
                    </label>
                    <select
                      required
                      value={baridiAmount}
                      onChange={(e) => setBaridiAmount(Number(e.target.value))}
                      disabled={!hasBaridimobAccount}
                      className="w-full min-h-[42px] rounded-lg border border-border-strong px-3 text-sm outline-none ltr-override"
                    >
                      {packs.map((pack) => (
                        <option key={pack.id} value={pack.priceDzd}>
                          {Number(pack.priceDzd).toLocaleString()} DZD · {pack.credits} {t.points}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {t.transactionRef}
                    </label>
                    <input
                      type="text"
                      value={baridiTxRef}
                      onChange={(e) => setBaridiTxRef(e.target.value)}
                      placeholder="TRX-..."
                      disabled={!hasBaridimobAccount}
                      className="w-full min-h-[42px] rounded-lg border border-border-strong px-3 text-sm outline-none ltr-override"
                    />
                  </div>
                </div>

                {/* Upload Dropzone */}
                <label
                  htmlFor="receipt-upload"
                  className="min-h-[80px] border-2 border-dashed border-border-strong hover:border-secondary rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer bg-surface-warm/50 hover:bg-surface-tint-teal/40 transition-all"
                >
                  <input
                    id="receipt-upload"
                    type="file"
                    accept=".png,.jpg,.jpeg,.pdf"
                    onChange={(e) => setBaridiFile(e.target.files?.[0] || null)}
                    disabled={!hasBaridimobAccount}
                    className="sr-only"
                  />
                  <span className="material-symbols-outlined text-secondary text-[24px] mb-1">upload_file</span>
                  <span className="text-xs font-semibold text-primary">
                    {baridiFile
                      ? baridiFile.name
                      : t.slipUploadPrompt}
                  </span>
                </label>

                {slipError && <p className="text-xs font-semibold text-error">{slipError}</p>}
                {slipSuccess && <p className="text-xs font-semibold text-secondary">{slipSuccess}</p>}
              </div>

              <button
                type="submit"
                disabled={submittingSlip || !hasBaridimobAccount}
                className="min-h-[44px] w-full border border-primary-container text-primary-container hover:bg-surface-subtle rounded-lg px-5 text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {submittingSlip
                    ? t.loading
                    : t.sendSlipBtn}
                </span>
              </button>
            </form>
          </div>
        </section>

        {/* 4. Readable Transaction Ledger */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-primary">
              {lang === 'ar'
                ? 'سجل المعاملات'
                : lang === 'fr'
                ? 'Historique des transactions'
                : 'Transaction history'}
            </h2>
            <span className="text-xs text-text-secondary">
              {lang === 'ar' ? 'آخر الحركات المالية' : lang === 'fr' ? 'Opérations récentes' : 'Recent activity'}
            </span>
          </div>

          <div className="bg-surface-canvas border border-border-subtle rounded-xl overflow-hidden shadow-sm">
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-text-secondary">
                {lang === 'ar'
                  ? 'لا توجد معاملات مسجلة بعد.'
                  : lang === 'fr'
                  ? 'Aucune transaction enregistrée.'
                  : 'No transactions recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="bg-surface-warm border-b border-border-subtle text-text-secondary text-xs font-semibold">
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'التفاصيل' : lang === 'fr' ? 'Détails' : 'Details'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'النقاط' : lang === 'fr' ? 'Crédits' : 'Credits'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'الحالة' : lang === 'fr' ? 'Statut' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-sm">
                    {transactions.map((tx) => {
                      const delta = Number(tx.creditsDelta ?? tx.amountCredits ?? 0);
                      const isPositive = delta > 0;
                      const isPending = tx.status === 'PENDING';
                      const isRejected = tx.status === 'REJECTED' || tx.status === 'FAILED';

                      return (
                        <tr key={tx.id} className="hover:bg-surface-warm/60 transition-colors">
                          <td className="py-3.5 px-4 text-xs text-text-secondary whitespace-nowrap">
                            {new Date(tx.createdAt).toLocaleDateString(
                              lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB',
                              { year: 'numeric', month: 'short', day: 'numeric' }
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-text-primary">
                            <div className="flex flex-wrap items-center gap-2">
                              <span>{formatTxLabel(tx)}</span>
                              {tx.notes && (
                                <span className="text-xs text-text-tertiary">({tx.notes})</span>
                              )}
                              {tx.proofImageUrl && (
                                <a
                                  href={getFileUrl(tx.proofImageUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-secondary underline"
                                >
                                  {lang === 'ar' ? 'عرض الوصل' : lang === 'fr' ? 'Voir reçu' : 'View receipt'}
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
                                isPositive
                                  ? 'bg-secondary-container/40 text-on-secondary-fixed-variant'
                                  : 'bg-surface-subtle text-text-secondary'
                              }`}
                            >
                              {isPositive ? `+${delta}` : delta} {t.points}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                isPending
                                  ? 'bg-amber-bg text-on-tertiary-fixed-variant'
                                  : isRejected
                                  ? 'bg-error-container text-on-error-container'
                                  : 'bg-surface-tint-teal text-secondary'
                              }`}
                            >
                              {formatStatus(tx.status || 'COMPLETED', lang)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>
    </ProShell>
  );
}

export default function ProWalletPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProWalletContent />
    </Suspense>
  );
}
