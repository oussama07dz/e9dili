'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { loginWithGoogle, setAuthSession, resolveSafeRoleRedirect } from '@/lib/api';
import { Language } from '@/lib/translations';
import { AuthUser, getErrorMessage } from '@/lib/types';

interface GoogleAuthButtonProps {
  lang: Language;
  mode?: 'signin' | 'signup' | 'continue';
  role?: 'CUSTOMER' | 'PRO';
  redirectUrl?: string;
  preventRedirect?: boolean;
  onSuccess?: (user: AuthUser) => void;
  onError?: (errorMessage: string) => void;
  onLoadingChange?: (loading: boolean) => void;
  className?: string;
}

const GIS_SCRIPT_ID = 'google-gis-script';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export default function GoogleAuthButton({
  lang,
  mode = 'continue',
  role = 'CUSTOMER',
  redirectUrl,
  preventRedirect = false,
  onSuccess,
  onError,
  onLoadingChange,
  className = '',
}: GoogleAuthButtonProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const renderedWidthRef = useRef<number>(0);
  const renderedLangRef = useRef<string>('');
  const initializedKeyRef = useRef<string>('');
  const credentialHandlerRef = useRef<(response: { credential?: string }) => void>(() => {});
  const onErrorRef = useRef<GoogleAuthButtonProps['onError']>(onError);

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Handle successful Google token credential response
  const handleCredentialResponse = useCallback(
    async (response: { credential?: string }) => {
      if (!response.credential) {
        onError?.(
          lang === 'ar'
            ? 'لم يتم استلام رمز التحقق من Google'
            : lang === 'fr'
            ? 'Aucun jeton de validation reçu de Google'
            : 'No validation token received from Google',
        );
        return;
      }

      setIsSubmitting(true);
      onLoadingChange?.(true);

      try {
        const res = await loginWithGoogle(response.credential, role);
        const token = res.accessToken || res.token;

        if (token) {
          await setAuthSession(token, res.user);

          if (onSuccess) {
            onSuccess(res.user);
          }

          if (!preventRedirect) {
            const target = resolveSafeRoleRedirect(lang, res.user?.role, redirectUrl);
            router.push(target);
          }
        } else {
          throw new Error(
            lang === 'ar'
              ? 'فشل تسجيل الدخول بواسطة Google'
              : lang === 'fr'
              ? 'Échec de connexion avec Google'
              : 'Google sign-in failed',
          );
        }
      } catch (err: unknown) {
        onError?.(
          getErrorMessage(
            err,
            lang === 'ar'
              ? 'حدث خطأ أثناء الاتصال بحساب Google'
              : lang === 'fr'
              ? 'Une erreur est survenue lors de la connexion Google'
              : 'An error occurred during Google sign-in',
          ),
        );
      } finally {
        setIsSubmitting(false);
        onLoadingChange?.(false);
      }
    },
    [lang, role, redirectUrl, preventRedirect, router, onSuccess, onError, onLoadingChange],
  );

  useEffect(() => {
    credentialHandlerRef.current = handleCredentialResponse;
  }, [handleCredentialResponse]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  // Load Google Identity Services script
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const getLoadErrorMessage = () =>
      lang === 'ar'
        ? 'تعذر تحميل خدمة Google Identity Services'
        : lang === 'fr'
        ? 'Impossible de charger Google Identity Services'
        : 'Failed to load Google Identity Services';

    const targetSrc = `${GIS_SCRIPT_URL}?hl=${lang}`;
    const existingScript = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    let cancelled = false;

    if (existingScript) {
      const sameLang = existingScript.getAttribute('data-lang') === lang;
      const failed = existingScript.getAttribute('data-error') === 'true';

      if (sameLang && !failed) {
        if (window.google?.accounts?.id) {
          queueMicrotask(() => {
            if (!cancelled) setScriptLoaded(true);
          });
          return () => {
            cancelled = true;
          };
        }
        const handleLoad = () => {
          if (!cancelled) setScriptLoaded(true);
        };
        const handleError = () => onErrorRef.current?.(getLoadErrorMessage());
        existingScript.addEventListener('load', handleLoad, { once: true });
        existingScript.addEventListener('error', handleError, { once: true });
        return () => {
          cancelled = true;
          existingScript.removeEventListener('load', handleLoad);
          existingScript.removeEventListener('error', handleError);
        };
      }
      // Language changed or previous load failed: replace script
      existingScript.remove();
      queueMicrotask(() => {
        if (!cancelled) setScriptLoaded(false);
      });
    }

    const script = document.createElement('script');
    script.id = GIS_SCRIPT_ID;
    script.setAttribute('data-lang', lang);
    script.src = targetSrc;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.setAttribute('data-loaded', 'true');
      if (!cancelled) setScriptLoaded(true);
    };
    script.onerror = () => {
      script.setAttribute('data-error', 'true');
      onErrorRef.current?.(getLoadErrorMessage());
    };

    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, [lang]);

  // Function to render Google button with appropriate measured width
  const renderGoogleButton = useCallback(() => {
    if (!containerRef.current || !window.google?.accounts?.id || !clientId) return;

    const parentWidth = containerRef.current.parentElement?.offsetWidth || containerRef.current.offsetWidth || 360;
    // Don't re-render if parent has no width (e.g., hidden modal)
    if (parentWidth <= 0) return;

    // Google renderButton width range is 200px - 400px
    const targetWidth = Math.min(Math.max(parentWidth, 220), 400);

    // If already rendered at this width for this language, don't flicker
    if (
      renderedLangRef.current === lang &&
      Math.abs(renderedWidthRef.current - targetWidth) < 15 &&
      containerRef.current.children.length > 0
    ) {
      return;
    }

    try {
      const initKey = `${clientId}:${lang}`;
      if (initializedKeyRef.current !== initKey) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp: { credential?: string }) => credentialHandlerRef.current(resp),
          cancel_on_tap_outside: true,
          auto_select: false,
          use_fedcm_for_button: true,
        });
        initializedKeyRef.current = initKey;
      }

      containerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(containerRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: targetWidth,
        locale: lang === 'ar' ? 'ar' : lang === 'fr' ? 'fr' : 'en',
      });
      renderedWidthRef.current = targetWidth;
      renderedLangRef.current = lang;
    } catch (err) {
      console.error('Failed to render Google button:', err);
    }
  }, [clientId, lang, mode]);

  // Initial render when script loads
  useEffect(() => {
    if (scriptLoaded) {
      renderGoogleButton();
    }
  }, [scriptLoaded, renderGoogleButton]);

  // Observe container size changes (e.g. when dialog opens or window resizes)
  useEffect(() => {
    if (!scriptLoaded || !containerRef.current) return;

    const observer = new ResizeObserver(() => {
      renderGoogleButton();
    });

    if (containerRef.current.parentElement) {
      observer.observe(containerRef.current.parentElement);
    }

    return () => observer.disconnect();
  }, [scriptLoaded, renderGoogleButton]);

  if (!clientId) {
    return (
      <div className="w-full py-2.5 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs text-center">
        {lang === 'ar'
          ? 'تنبيه: NEXT_PUBLIC_GOOGLE_CLIENT_ID غير مكوّن'
          : lang === 'fr'
          ? 'Google Client ID non configuré'
          : 'Google Client ID not configured'}
      </div>
    );
  }

  return (
    <div className={`w-full flex flex-col items-center justify-center ${className}`}>
      {isSubmitting && (
        <div className="mb-2 flex items-center gap-2 text-xs text-brand-emerald font-semibold animate-pulse">
          <div className="w-3.5 h-3.5 border-2 border-brand-emerald border-t-transparent rounded-full animate-spin" />
          <span>
            {lang === 'ar'
              ? 'جاري التحقق وتسجيل الدخول...'
              : lang === 'fr'
              ? 'Vérification en cours...'
              : 'Verifying and signing in...'}
          </span>
        </div>
      )}

      {/* Target DOM node for Google iframe button */}
      <div
        ref={containerRef}
        className="w-full flex justify-center min-h-[44px] transition-opacity duration-200"
        style={{ opacity: scriptLoaded ? 1 : 0.6 }}
      >
        {!scriptLoaded && (
          <div className="w-full max-w-[380px] h-[44px] rounded-xl border border-border-strong bg-surface-subtle animate-pulse flex items-center justify-center gap-2 text-xs text-text-tertiary">
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>
              {lang === 'ar'
                ? 'تحميل خدمة Google...'
                : lang === 'fr'
                ? 'Chargement Google...'
                : 'Loading Google service...'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
