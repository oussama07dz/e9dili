'use client';

import { useCallback } from 'react';

const GIS_SCRIPT_ID = 'google-gis-script';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

function loadGISScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Not in browser environment'));
      return;
    }

    // Already loaded
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }

    // Script tag already in DOM (loading in progress)
    if (document.getElementById(GIS_SCRIPT_ID)) {
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(interval);
          resolve();
        }
      }, 100);
      const timeout = setTimeout(() => {
        clearInterval(interval);
        reject(new Error('Google Identity Services failed to load (timeout)'));
      }, 10000);
      // Clear timeout if resolved
      void Promise.resolve().then(() => clearTimeout(timeout));
      return;
    }

    // Inject script tag
    const script = document.createElement('script');
    script.id = GIS_SCRIPT_ID;
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Failed to load Google Identity Services. Check your internet connection.'));
    document.head.appendChild(script);
  });
}

/**
 * React hook that provides a `signIn` function to trigger the real Google
 * account picker popup via Google Identity Services (GIS).
 *
 * @param onToken  Callback called with the Google id_token (JWT credential)
 *                 once the user successfully picks an account.
 */
export function useGoogleSignIn(onToken: (idToken: string) => Promise<void>) {
  const signIn = useCallback(async () => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    if (!clientId) {
      throw new Error(
        'Google Client ID non configuré. Ajoutez NEXT_PUBLIC_GOOGLE_CLIENT_ID dans .env.local',
      );
    }

    await loadGISScript();

    return new Promise<void>((resolve, reject) => {
      window.google!.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) {
            reject(new Error(response.error || 'Google sign-in annulé'));
            return;
          }
          try {
            await onToken(response.credential);
            resolve();
          } catch (err) {
            reject(err);
          }
        },
        cancel_on_tap_outside: true,
        ux_mode: 'popup',
        context: 'signin',
      });

      window.google!.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed()) {
          // One Tap was suppressed (e.g. user previously dismissed it,
          // or third-party cookies are blocked). Surface a clear error.
          const reason = notification.getNotDisplayedReason();
          reject(
            new Error(
              reason === 'suppressed_by_user'
                ? 'Google sign-in supprimé. Veuillez réessayer ou utiliser votre mot de passe.'
                : `Google sign-in non disponible: ${reason}. Essayez en navigation normale.`,
            ),
          );
        } else if (notification.isSkippedMoment()) {
          reject(new Error('Google sign-in ignoré. Veuillez réessayer.'));
        }
        // isDismissedMoment() = user closed the popup → let the initialize
        // callback handle it (credential will be absent → reject above).
      });
    });
  }, [onToken]);

  return { signIn };
}
