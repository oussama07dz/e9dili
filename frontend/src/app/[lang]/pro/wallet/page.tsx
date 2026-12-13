'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { translations, Language, resolveLanguage, formatStatus } from '@/lib/translations';
import {
  fetchBillingPacks,
  submitBaridiMobSlip,
  fetchWallet,
  createChargilyCheckout,
  uploadFile,
  getFileUrl,
  clearAuthSession,
} from '@/lib/api';
import ProShell from '@/components/ProShell';

function ProWalletContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const [packs, setPacks] = useState<any[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string>('standard_120');
  const [walletData, setWalletData] = useState<any | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(true);

  const [baridiAmount, setBaridiAmount] = useState<number>(1500);
  const [baridiTxRef, setBaridiTxRef] = useState<string>('');
  const [baridiFile, setBaridiFile] = useState<File | null>(null);
  const [submittingSlip, setSubmittingSlip] = useState(false);
  const [slipSuccess, setSlipSuccess] = useState<string | null>(null);
  const [slipError, setSlipError] = useState<string | null>(null);

  const [chargilyLoading, setChargilyLoading] = useState(false);
  const [chargilyError, setChargilyError] = useState<string | null>(null);
  const [copiedRip, setCopiedRip] = useState(false);

  const loadWallet = () => {
    const token = localStorage.getItem('eqdili_token');
    if (token) {
      setLoadingWallet(true);
      fetchWallet(token)
        .then((data) => setWalletData(data))
        .catch((err: any) => {
          if (err?.status === 401) {
            clearAuthSession();
            router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/pro/wallet`)}`);
          } else {
            setWalletData({ walletBalanceCredits: 0, transactions: [] });
          }
        })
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
        setSelectedPackId(data[1]?.id || data[0].id);
        setBaridiAmount(data[1]?.priceDzd || data[0].priceDzd || 1500);
      } else {
        const defaults = [
          { id: 'starter_50', credits: 50, priceDzd: 750 },
          { id: 'standard_120', credits: 120, priceDzd: 1500, recommended: true },
          { id: 'master_300', credits: 300, priceDzd: 3000 },
        ];
        setPacks(defaults);
        setSelectedPackId('standard_120');
      }
    });
  }, [lang]);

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

    setSubmittingSlip(true);
    try {
      const uploadRes = await uploadFile(baridiFile, 'document');
      await submitBaridiMobSlip(
        {
          amountDzd: Number(baridiAmount),
          proofImageUrl: uploadRes.url,
          notes: baridiTxRef ? `Réf: ${baridiTxRef}` : undefined,
        },
        token
      );
      setSlipSuccess(
        lang === 'ar'
          ? 'تم استلام وصل بريدي موب بنجاح! سيتم التحقق وشحن رصيدك في أقرب وقت.'
          : 'Reçu BaridiMob transmis avec succès !'
      );
      setBaridiTxRef('');
      setBaridiFile(null);
      loadWallet();
    } catch (err: any) {
      setSlipError(err.message || 'Error submitting slip');
    } finally {
      setSubmittingSlip(false);
    }
  };

  const handleChargilyPay = async () => {
    if (!selectedPack) return;
    setChargilyError(null);
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setChargilyError(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : 'Login required');
      return;
    }

    setChargilyLoading(true);
    try {
      const res = await createChargilyCheckout(selectedPack.id, token);
      if (res?.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      } else {
        throw new Error('No checkout URL received from gateway');
      }
    } catch (err: any) {
      setChargilyError(err.message || 'Chargily checkout error');
    } finally {
      setChargilyLoading(false);
    }
  };

  const copyRip = () => {
    navigator.clipboard?.writeText('00799999002458123456');
    setCopiedRip(true);
    setTimeout(() => setCopiedRip(false), 2000);
  };

  const balanceCredits = walletData?.walletBalanceCredits ?? 0;
  const transactions = Array.isArray(walletData?.transactions) ? walletData.transactions : [];
  const approxQuotes = Math.floor(balanceCredits / 10);

  return (
    <ProShell lang={lang} activeNav="wallet" creditsOverride={balanceCredits}>
      <div className="space-y-8">
        {/* 1. Page Header & Plain Pricing Explanation (Stitch 14) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-primary">
              {lang === 'ar' ? 'محفظة النقاط' : t.walletBalance}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-secondary bg-surface-tint-teal px-3 py-1.5 rounded-full self-start">
              <span className="material-symbols-outlined text-[18px]">shield</span>
              <span>
                {lang === 'ar' ? 'شفافية كاملة بدون عمولات' : '0% de commission sur le cash'}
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
                : 'Vous payez uniquement pour envoyer vos devis aux clients. Eqdili ne prend aucune commission sur vos interventions payées en espèces.'}
            </p>
          </div>
        </section>

        {/* 2. Current Balance & Low Balance Notice */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5" id="balance-section">
          <div className="lg:col-span-7 bg-primary-container text-on-primary rounded-xl p-6 flex flex-col justify-between gap-6 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-primary-fixed">
                  {lang === 'ar' ? 'الرصيد الحالي المتاح' : 'Solde disponible'}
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
                    : `Suffisant pour environ ${approxQuotes} devis`}
                </span>
              </div>
              <span className="text-[11px] font-semibold bg-on-primary/15 text-on-primary px-3 py-1 rounded-full">
                {lang === 'ar' ? '10 نقاط / عرض متوسط' : '10 pts / devis'}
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
                    ? lang === 'ar' ? 'رصيدك منخفض' : 'Solde faible'
                    : lang === 'ar' ? 'حالة التنبيه الهادئ' : 'Statut du solde'}
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {balanceCredits < 20
                    ? lang === 'ar'
                      ? 'رصيدك الحالي أقل من 20 نقطة. اشحن رصيدك لتواصل إرسال العروض.'
                      : 'Votre solde est inférieur à 20 points. Rechargez à tout moment.'
                    : lang === 'ar'
                    ? 'رصيدك جاهز لتقديم العروض. نعلمك هنا بهدوء إذا انخفض عن 20 نقطة.'
                    : 'Votre solde est prêt. Nous vous préviendrons ici s’il passe sous 20 points.'}
                </p>
              </div>
            </div>
            <a
              href="#recharge-section"
              className="min-h-[40px] inline-flex items-center justify-end gap-1 text-xs font-bold text-secondary hover:text-brand-emerald"
            >
              <span>{lang === 'ar' ? 'شحن الآن' : 'Recharger'}</span>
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
                : 'Choisissez un pack puis complétez le paiement via votre méthode préférée.'}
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
                          {lang === 'ar' ? 'الأكثر طلباً' : 'Populaire'}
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
                        {lang === 'ar' ? 'شحن فوري وآمن' : 'Crédit instantané'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold bg-secondary-container/50 text-on-secondary-fixed-variant px-2.5 py-1 rounded-full">
                    {lang === 'ar' ? 'فوري' : 'Instantané'}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {lang === 'ar'
                    ? 'تُضاف النقاط فورياً بعد إتمام الدفع عبر بوابة Chargily الرسمية.'
                    : 'Vos points sont crédités immédiatement après paiement via Chargily Pay.'}
                </p>

                {selectedPack && (
                  <div className="bg-surface-warm rounded-lg p-3.5 border border-border-subtle flex items-center justify-between">
                    <span className="text-xs text-text-secondary">
                      {lang === 'ar' ? 'المبلغ المختار:' : 'Pack sélectionné :'}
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
                    : 'Payer via Chargily'}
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
                        {lang === 'ar' ? 'تحويل بريدي مع رفع الوصل' : 'Virement RIP avec reçu'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold bg-amber-bg text-on-tertiary-fixed-variant px-2.5 py-1 rounded-full">
                    {lang === 'ar' ? 'مراجعة يدوية' : 'Manuel'}
                  </span>
                </div>

                {/* Copyable RIP */}
                <div className="bg-surface-warm rounded-lg p-3 border border-border-subtle flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-text-secondary">
                      {lang === 'ar' ? 'رقم الحساب البريدي (RIP)' : 'Numéro RIP'}
                    </p>
                    <p className="text-sm font-bold text-primary tracking-wide truncate" dir="ltr">
                      00799999 0024581234 56
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={copyRip}
                    className="min-h-[40px] px-3 rounded-lg bg-surface-canvas border border-border-subtle text-primary text-xs font-semibold hover:bg-surface-subtle flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">content_copy</span>
                    <span>{copiedRip ? (lang === 'ar' ? 'تم النسخ' : 'Copié') : lang === 'ar' ? 'نسخ' : 'Copier'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {lang === 'ar' ? 'المبلغ (دج)' : 'Montant (DZD)'}
                    </label>
                    <input
                      type="number"
                      min={500}
                      required
                      value={baridiAmount}
                      onChange={(e) => setBaridiAmount(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-lg border border-border-strong px-3 text-sm outline-none ltr-override"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">
                      {lang === 'ar' ? 'رقم العملية (اختياري)' : 'Réf. (optionnel)'}
                    </label>
                    <input
                      type="text"
                      value={baridiTxRef}
                      onChange={(e) => setBaridiTxRef(e.target.value)}
                      placeholder="TRX-..."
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
                    className="sr-only"
                  />
                  <span className="material-symbols-outlined text-secondary text-[24px] mb-1">upload_file</span>
                  <span className="text-xs font-semibold text-primary">
                    {baridiFile
                      ? baridiFile.name
                      : lang === 'ar'
                      ? 'رفع وصل التحويل — PNG, JPG, PDF'
                      : 'Téléverser le reçu (PNG, JPG, PDF)'}
                  </span>
                </label>

                {slipError && <p className="text-xs font-semibold text-error">{slipError}</p>}
                {slipSuccess && <p className="text-xs font-semibold text-secondary">{slipSuccess}</p>}
              </div>

              <button
                type="submit"
                disabled={submittingSlip}
                className="min-h-[44px] w-full border border-primary-container text-primary-container hover:bg-surface-subtle rounded-lg px-5 text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {submittingSlip
                    ? t.loading
                    : lang === 'ar'
                    ? 'إرسال وصل التحويل للمراجعة'
                    : 'Envoyer le reçu'}
                </span>
              </button>
            </form>
          </div>
        </section>

        {/* 4. Readable Transaction Ledger */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-primary">
              {lang === 'ar' ? 'سجل المعاملات' : 'Historique des transactions'}
            </h2>
            <span className="text-xs text-text-secondary">
              {lang === 'ar' ? 'آخر الحركات المالية' : 'Opérations récentes'}
            </span>
          </div>

          <div className="bg-surface-canvas border border-border-subtle rounded-xl overflow-hidden shadow-sm">
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-text-secondary">
                {lang === 'ar' ? 'لا توجد معاملات مسجلة بعد.' : 'Aucune transaction enregistrée.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="bg-surface-warm border-b border-border-subtle text-text-secondary text-xs font-semibold">
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'التفاصيل' : 'Détails'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'النقاط' : 'Crédits'}</th>
                      <th className="py-3.5 px-4 text-start">{lang === 'ar' ? 'الحالة' : 'Statut'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-sm">
                    {transactions.map((tx: any) => {
                      const isPositive = Number(tx.amountCredits) > 0;
                      const isPending = tx.status === 'PENDING';
                      const isRejected = tx.status === 'REJECTED' || tx.status === 'FAILED';

                      return (
                        <tr key={tx.id} className="hover:bg-surface-warm/60 transition-colors">
                          <td className="py-3.5 px-4 text-xs text-text-secondary whitespace-nowrap">
                            {new Date(tx.createdAt).toLocaleDateString(
                              lang === 'ar' ? 'ar-DZ' : 'fr-DZ',
                              { year: 'numeric', month: 'short', day: 'numeric' }
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-text-primary">
                            <div className="flex flex-wrap items-center gap-2">
                              <span>{tx.description || tx.type}</span>
                              {tx.proofImageUrl && (
                                <a
                                  href={getFileUrl(tx.proofImageUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-secondary underline"
                                >
                                  {lang === 'ar' ? 'عرض الوصل' : 'Voir reçu'}
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                                isPositive
                                  ? 'bg-secondary-container/40 text-on-secondary-fixed-variant'
                                  : 'bg-surface-subtle text-text-secondary'
                              }`}
                            >
                              {isPositive ? `+${tx.amountCredits}` : tx.amountCredits} {t.points}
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
