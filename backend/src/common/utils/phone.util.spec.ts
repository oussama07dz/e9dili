import { BadRequestException } from '@nestjs/common';
import {
  looksLikePhoneNumber,
  normalizeAlgerianPhone,
  tryNormalizeAlgerianPhone,
} from './phone.util';

describe('Algerian Phone Number E.164 Normalizer', () => {
  it('should normalize standard 10-digit mobile starting with 06 (Mobilis)', () => {
    expect(normalizeAlgerianPhone('0661234567')).toBe('+213661234567');
  });

  it('should normalize standard 10-digit mobile starting with 05 (Ooredoo)', () => {
    expect(normalizeAlgerianPhone('0550123456')).toBe('+213550123456');
  });

  it('should normalize standard 10-digit mobile starting with 07 (Djezzy)', () => {
    expect(normalizeAlgerianPhone('0770987654')).toBe('+213770987654');
  });

  it('should normalize phone numbers with international prefix 00213', () => {
    expect(normalizeAlgerianPhone('00213661234567')).toBe('+213661234567');
  });

  it('should normalize phone numbers starting with 213 without plus', () => {
    expect(normalizeAlgerianPhone('213661234567')).toBe('+213661234567');
  });

  it('should keep already normalized +213 phone numbers unchanged', () => {
    expect(normalizeAlgerianPhone('+213661234567')).toBe('+213661234567');
  });

  it('should clean spaces, hyphens and dots from phone strings', () => {
    expect(normalizeAlgerianPhone('06 61 23 45 67')).toBe('+213661234567');
    expect(normalizeAlgerianPhone('05-50-12-34-56')).toBe('+213550123456');
    expect(normalizeAlgerianPhone('+213.770.98.76.54')).toBe('+213770987654');
  });

  it('should strictly reject malformed strings, emails, and non-mobile prefixes', () => {
    expect(() => normalizeAlgerianPhone('abc')).toThrow(BadRequestException);
    expect(() => normalizeAlgerianPhone('foo@bar.com')).toThrow(BadRequestException);
    expect(() => normalizeAlgerianPhone('0412345678')).toThrow(BadRequestException);
    expect(() => normalizeAlgerianPhone('+21366123')).toThrow(BadRequestException);
    expect(tryNormalizeAlgerianPhone('foo@bar.com')).toBeNull();
    expect(looksLikePhoneNumber('foo@bar.com')).toBe(false);
    expect(looksLikePhoneNumber('0661234567')).toBe(true);
  });
});
