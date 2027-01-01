'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchProProfile, submitQuote } from '@/lib/api';
import { Language, translations } from '@/lib/translations';
import { getErrorCode, getErrorMessage } from '@/lib/types';

interface ChatOfferModalProps {
  lang: Language;
  requestId: string;
  token: string;
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}

export default function ChatOfferModal({
  lang,
  requestId,
  token,
  isOpen,
  onClose,
  onSubmitted,
}: ChatOfferModalProps) {
  const t = translations[lang] || translations.ar;

  const [priceMin, setPriceMin] = useState('2500');
  const [priceMax, setPriceMax] = useState('');
  const [duration, setDuration] = useState(
    lang === 'ar' ? 'اليوم، خلال ساعتين' : lang === 'fr' ? 'Aujourd’hui, sous 2h' : 'Today, within 2h',
  );
  const [note, setNote] = useState('');
  const [confirmSpend, setConfirmSpend] = useState(false);
  const [walletCredits, setWalletCredits] = useState<number>(0);
  const [loadingCredits, setLoadingCredits] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !token) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setError(null);
        setErrorCode(null);
        setConfirmSpend(false);
        setLoadingCredits(true);
      }
    });
    fetchProProfile(token)
      .then((profile) => {
        if (!cancelled && profile) {
          setWalletCredits(Number(profile.walletBalanceCredits ?? 0));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCredits(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, token]);

  if (!isOpen) return null;

  const leadCost = 10;
  const remainingCredits = Math.max(0, walletCredits - leadCost);
  const insufficient = !loadingCredits && walletCredits < leadCost;

  const arrivalChips = [
    lang === 'ar' ? 'اليوم، خلال ساعتين' : lang === 'fr' ? 'Aujourd’hui, sous 2h' : 'Today, within 2h',
    lang === 'ar' ? 'غداً صباحاً' : lang === 'fr' ? 'Demain matin' : 'Tomorrow morning',
    lang === 'ar' ? 'مدة الإنجاز ~1 ساعة' : lang === 'fr' ? 'Durée ~1 heure' : 'Duration ~1 hr',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmSpend || insufficient || submitting) return;
    setError(null);
    setErrorCode(null);

    const parsedMin = Number(priceMin);
    const parsedMax = priceMax.trim() ? Number(priceMax) : undefined;
    if (!Number.isFinite(parsedMin) || parsedMin < 500) {
      setError(
        lang === 'ar'
          ? 'السعر الأدنى يجب أن يكون 500 دج على الأقل'
          : lang === 'fr'
          ? 'Le prix minimum doit être d’au moins 500 DZD'
          : 'Minimum price must be at least 500 DZD',
      );
      return;
    }
    if (parsedMax !== undefined && (!Number.isFinite(parsedMax) || parsedMax < parsedMin)) {
      setError(
        lang === 'ar'
          ? 'السعر الأقصى يجب أن يكون أكبر من أو يساوي السعر الأدنى'
          : lang === 'fr'
          ? 'Le prix maximum doit être supérieur ou égal au minimum'
          : 'Maximum price must be greater than or equal to minimum price',
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitQuote(
        {
          requestId,
          estimatedPriceMinDzd: parsedMin,
          estimatedPriceMaxDzd: parsedMax,
          message: note.trim() ? `${note.trim()} (${duration})` : duration,
        },
        token,
      );
      onSubmitted();
      onClose();
    } catch (err: unknown) {
      const code = getErrorCode(err);
      setErrorCode(code || null);
      if (code === 'EMAIL_NOT_VERIFIED') {
        setError(t.emailNotVerifiedAction);
      } else {
        setError(getErrorMessage(err, 'Failed to submit offer'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-forest-dark/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-surface-container-lowest w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 elevation-3 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <h2 className="text-base sm:text-lg font-bold text-primary">
            {t.chatInitialOfferTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="w-9 h-9 rounded-full hover:bg-surface-subtle flex items-center justify-center text-text-secondary cursor-pointer"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-primary" htmlFor="offer-price-min">
                {t.quotePriceLabel} *
              </label>
              <div className="relative flex items-center" dir="ltr">
                <input
                  id="offer-price-min"
                  type="number"
                  min={500}
                  required
                  value={priceMin}
                  onChange={(e) => setPriceMin(e.target.value)}
                  className="w-full min-h-[44px] bg-white border border-border-strong rounded-xl pl-3 pr-12 text-sm font-bold text-primary outline-none focus:border-primary-container"
                />
                <span className="absolute right-3 text-[11px] font-bold text-text-secondary">
                  DZD
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-primary" htmlFor="offer-price-max">
                {lang === 'ar' ? 'السعر الأقصى (اختياري)' : lang === 'fr' ? 'Prix max (optionnel)' : 'Max price (optional)'}
              </label>
              <div className="relative flex items-center" dir="ltr">
                <input
                  id="offer-price-max"
                  type="number"
                  min={500}
                  value={priceMax}
                  onChange={(e) => setPriceMax(e.target.value)}
                  placeholder="—"
                  className="w-full min-h-[44px] bg-white border border-border-strong rounded-xl pl-3 pr-12 text-sm font-bold text-primary outline-none focus:border-primary-container"
                />
                <span className="absolute right-3 text-[11px] font-bold text-text-secondary">
                  DZD
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-primary">{t.quoteDurationLabel}</label>
            <div className="flex flex-wrap gap-1.5">
              {arrivalChips.map((chip) => {
                const active = duration === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setDuration(chip)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      active
                        ? 'border-primary-container bg-primary-container text-on-primary'
                        : 'border-border-subtle bg-white text-on-surface-variant hover:bg-surface-subtle'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-primary" htmlFor="offer-note">
              {t.quoteNoteLabel}
            </label>
            <textarea
              id="offer-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'تفاصيل العمل أو قطع الغيار...'
                  : lang === 'fr'
                  ? 'Détails de l’intervention ou des pièces...'
                  : 'Details about the work or spare parts...'
              }
              className="w-full rounded-xl border border-border-strong bg-white p-3 text-xs sm:text-sm outline-none focus:border-primary-container resize-none"
            />
          </div>

          <div className="bg-surface-tint-teal rounded-xl p-3 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">
                {lang === 'ar' ? 'تكلفة إرسال العرض:' : lang === 'fr' ? 'Coût du devis :' : 'Quote fee:'}
              </span>
              <span className="font-bold text-primary">
                {leadCost} {t.points}
              </span>
            </div>
            <p className="font-semibold text-secondary">
              {loadingCredits
                ? t.loading
                : lang === 'ar'
                ? `الرصيد: ${walletCredits} ← المتبقي: ${remainingCredits} نقطة`
                : `Balance: ${walletCredits} → Remaining: ${remainingCredits} pts`}
            </p>
          </div>

          {insufficient && (
            <div className="bg-amber-bg/70 border border-amber-star/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-on-tertiary-fixed-variant">
                {lang === 'ar' ? 'رصيد غير كافٍ' : lang === 'fr' ? 'Solde insuffisant' : 'Insufficient credits'}
              </span>
              <Link
                href={`/${lang}/pro/wallet`}
                className="font-bold text-primary-container hover:underline"
              >
                {t.rechargeWallet}
              </Link>
            </div>
          )}

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmSpend}
              onChange={(e) => setConfirmSpend(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-border-strong text-primary-container focus:ring-primary-container shrink-0"
            />
            <span className="text-xs text-on-surface leading-relaxed">
              {lang === 'ar'
                ? 'أؤكد خصم 10 نقاط لإرسال العرض الأولي للزبون'
                : lang === 'fr'
                ? 'Je confirme la déduction de 10 points pour envoyer cette offre initiale'
                : 'I confirm deducting 10 points to send this initial offer'}
            </span>
          </label>

          {error && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-semibold space-y-2">
              <p>{error}</p>
              {errorCode === 'EMAIL_NOT_VERIFIED' && (
                <Link
                  href={`/${lang}/auth/verify-email`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-xs font-bold hover:bg-brand-emerald transition-colors"
                >
                  <span>{t.emailNotVerifiedCta}</span>
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!confirmSpend || insufficient || submitting || loadingCredits}
            className="w-full min-h-[46px] rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold disabled:opacity-45 cursor-pointer"
          >
            {submitting ? t.loading : t.chatMakeInitialOffer}
          </button>
        </form>
      </div>
    </div>
  );
}
