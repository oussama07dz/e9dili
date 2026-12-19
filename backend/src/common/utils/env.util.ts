import * as crypto from 'crypto';

const DEV_JWT_FALLBACK = 'eqdili_dev_jwt_secret_super_secure_key_2026';

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) {
    return secret;
  }
  if (isProductionRuntime()) {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return DEV_JWT_FALLBACK;
}

export function getResetTokenSecret(): string {
  const explicit = process.env.JWT_RESET_SECRET?.trim();
  if (explicit) {
    return explicit;
  }
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update('eqdili-pwd-reset-v1')
    .digest('hex');
}

export function getUploadSigningSecret(): string {
  const explicit = process.env.UPLOAD_SIGNING_SECRET?.trim();
  if (explicit) {
    return explicit;
  }
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update('eqdili-upload-sign-v1')
    .digest('hex');
}

export function computePasswordVersion(passwordHash?: string | null): string {
  return crypto
    .createHash('sha256')
    .update(passwordHash || 'oauth-only')
    .digest('hex')
    .slice(0, 16);
}

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPublicApiBaseUrl(): string {
  const explicit = process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (explicit) {
    return explicit;
  }
  const port = process.env.PORT || 3000;
  return `http://localhost:${port}`;
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.FRONTEND_URL || '';
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function getPrimaryFrontendUrl(fallback = 'http://localhost:3001'): string {
  const origins = getAllowedOrigins();
  if (origins.length > 0) {
    return origins[0];
  }
  return fallback.replace(/\/+$/, '');
}

export function isOriginAllowed(origin?: string): boolean {
  // Allow non-browser / server-to-server / webhook requests without an Origin header
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowedOrigins = getAllowedOrigins();
  if (allowedOrigins.length > 0) {
    return allowedOrigins.includes(normalized);
  }
  return !isProductionRuntime();
}
