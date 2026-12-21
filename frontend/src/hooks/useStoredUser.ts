'use client';

import { useSyncExternalStore } from 'react';
import type { AuthUser } from '@/lib/types';

function subscribeStoredAuth(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('auth-change', callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('auth-change', callback);
    window.removeEventListener('storage', callback);
  };
}

function getStoredUserRawSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('eqdili_token');
  if (!token) return null;
  return localStorage.getItem('eqdili_user');
}

function getStoredUserOnlyRawSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('eqdili_user');
}

function getServerSnapshot(): string | null {
  return null;
}

export function useStoredUser(requireToken = true): AuthUser | null {
  const raw = useSyncExternalStore(
    subscribeStoredAuth,
    requireToken ? getStoredUserRawSnapshot : getStoredUserOnlyRawSnapshot,
    getServerSnapshot,
  );
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}
