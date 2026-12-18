/**
 * Helper to normalize Algerian phone numbers into E.164 format (+213XXXXXXXXX).
 * Handles:
 * - 0661234567 -> +213661234567
 * - 0551234567 -> +213551234567
 * - 0771234567 -> +213771234567
 * - 213XXXXXXXXX -> +213XXXXXXXXX
 * - +213XXXXXXXXX -> +213XXXXXXXXX
 */
export function normalizeAlgerianPhone(phone: string): string {
  if (!phone) return phone;
  const cleaned = phone.replace(/[\s\-\(\)\.]/g, '');

  if (cleaned.startsWith('+213')) {
    return cleaned;
  }
  if (cleaned.startsWith('00213')) {
    return '+' + cleaned.substring(2);
  }
  if (cleaned.startsWith('213')) {
    return '+' + cleaned;
  }
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return '+213' + cleaned.substring(1);
  }
  if (/^[567]\d{8}$/.test(cleaned)) {
    return '+213' + cleaned;
  }

  return cleaned;
}
