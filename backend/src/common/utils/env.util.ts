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
