import { BadRequestException } from '@nestjs/common';

const ALGERIAN_MOBILE_E164_REGEX = /^\+213[567]\d{8}$/;

/**
 * Helper to normalize Algerian mobile phone numbers into strict E.164 format (+213XXXXXXXXX).
 * Accepts:
 * - 0661234567 -> +213661234567
 * - 0551234567 -> +213551234567
 * - 0771234567 -> +213771234567
 * - 661234567  -> +213661234567
 * - 213XXXXXXXXX -> +213XXXXXXXXX
 * - 00213XXXXXXXXX -> +213XXXXXXXXX
 * - +213XXXXXXXXX -> +213XXXXXXXXX
 * Returns null if the input does not represent a valid Algerian mobile number.
 */
export function tryNormalizeAlgerianPhone(phone: string): string | null {
  if (!phone || typeof phone !== 'string') return null;
  const cleaned = phone.replace(/[\s\-\(\)\.]/g, '');
  if (!cleaned) return null;

  let candidate: string | null = null;
  if (cleaned.startsWith('+213')) {
    candidate = cleaned;
  } else if (cleaned.startsWith('00213')) {
    candidate = '+' + cleaned.substring(2);
  } else if (cleaned.startsWith('213')) {
    candidate = '+' + cleaned;
  } else if (cleaned.startsWith('0') && cleaned.length === 10) {
    candidate = '+213' + cleaned.substring(1);
  } else if (/^[567]\d{8}$/.test(cleaned)) {
    candidate = '+213' + cleaned;
  }

  if (!candidate || !ALGERIAN_MOBILE_E164_REGEX.test(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * Checks whether an identifier looks like a phone number rather than an email address.
 */
export function looksLikePhoneNumber(identifier: string): boolean {
  if (!identifier || typeof identifier !== 'string') return false;
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) return false;
  return /^[+\d][\d\s\-\(\)\.]{5,}$/.test(trimmed);
}

/**
 * Strictly normalizes an Algerian mobile phone number to +213[567]XXXXXXXX.
 * Throws BadRequestException for unrecognized or malformed formats.
 */
export function normalizeAlgerianPhone(phone: string): string {
  const normalized = tryNormalizeAlgerianPhone(phone);
  if (!normalized) {
    throw new BadRequestException(
      'Invalid Algerian phone number. Expected mobile format: +213[5/6/7]XXXXXXXX or 0[5/6/7]XXXXXXXX',
    );
  }
  return normalized;
}
