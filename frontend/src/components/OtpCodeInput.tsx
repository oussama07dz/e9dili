'use client';

import React, { useRef } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
  idPrefix?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
}

export default function OtpCodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  hasError = false,
  idPrefix = 'otp-digit',
  ariaLabel = '6-digit verification code',
  autoFocus = false,
}: OtpCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const cleanValue = value.replace(/\D/g, '').slice(0, length);
  const digits = Array.from({ length }, (_, idx) => cleanValue[idx] || '');

  const focusIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputRefs.current[clamped]?.focus();
  };

  const commitValue = (nextDigits: string[], nextFocusIndex?: number) => {
    const joined = nextDigits.join('').slice(0, length);
    onChange(joined);
    if (nextFocusIndex !== undefined) {
      focusIndex(nextFocusIndex);
    }
    if (joined.length === length && !/\D/.test(joined)) {
      onComplete?.(joined);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const numeric = raw.replace(/\D/g, '');
    if (!numeric) {
      const next = [...digits];
      next[index] = '';
      commitValue(next);
      return;
    }

    if (numeric.length > 1) {
      const next = [...digits];
      for (let i = 0; i < numeric.length && index + i < length; i++) {
        next[index + i] = numeric[i];
      }
      const focusTarget = Math.min(length - 1, index + numeric.length);
      commitValue(next, focusTarget);
      return;
    }

    const next = [...digits];
    next[index] = numeric;
    commitValue(next, index < length - 1 ? index + 1 : index);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        commitValue(next);
        e.preventDefault();
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        commitValue(next, index - 1);
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft') {
      if (index > 0) {
        e.preventDefault();
        focusIndex(index - 1);
      }
    } else if (e.key === 'ArrowRight') {
      if (index < length - 1) {
        e.preventDefault();
        focusIndex(index + 1);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length }, (_, idx) => pasted[idx] || '');
    const focusTarget = Math.min(length - 1, pasted.length - 1);
    commitValue(next, focusTarget);
  };

  return (
    <div
      dir="ltr"
      role="group"
      aria-label={ariaLabel}
      className="flex items-center justify-center gap-2 sm:gap-2.5 w-full ltr-override"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          id={`${idPrefix}-${index}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoFocus={autoFocus && index === 0}
          maxLength={length}
          disabled={disabled}
          value={digit}
          aria-label={`${ariaLabel} (${index + 1}/${length})`}
          aria-invalid={hasError || undefined}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={`w-11 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-bold rounded-lg border outline-none transition-all tabular-nums disabled:opacity-50 disabled:cursor-not-allowed ${
            hasError
              ? 'border-error bg-error-container/30 text-on-error-container focus:border-error focus:ring-2 focus:ring-error/25'
              : 'border-border-subtle bg-surface-subtle text-primary focus:bg-surface-canvas focus:border-primary-container focus:ring-2 focus:ring-primary-container/20'
          }`}
        />
      ))}
    </div>
  );
}
