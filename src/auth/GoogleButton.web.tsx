import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { GOOGLE_WEB_CLIENT_ID } from './googleConfig';

type GoogleIdentity = {
  accounts: {
    id: {
      initialize(options: object): void;
      renderButton(parent: HTMLElement, options: object): void;
      disableAutoSelect(): void;
    };
  };
};
declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

export const googleAvailable = Boolean(GOOGLE_WEB_CLIENT_ID);

let loading: Promise<GoogleIdentity> | null = null;
/** Loads Google Identity Services once. */
function loadGoogle(): Promise<GoogleIdentity> {
  loading ??= new Promise((resolve, reject) => {
    if (window.google?.accounts) return resolve(window.google);
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      if (window.google?.accounts?.id) return resolve(window.google);
      loading = null;
      reject(new Error('Google sign-in failed to load'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('Google sign-in failed to load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export async function googleSignOut() {
  window.google?.accounts.id.disableAutoSelect();
}

/** Google's own "Continue with Google" button; hands the ID token to onToken. */
export function GoogleButton({ onToken, onError }: { onToken: (idToken: string) => Promise<void>; onError: (message: string) => void }) {
  const ref = useRef<HTMLElement | null>(null);
  const handlers = useRef({ onToken, onError });
  handlers.current = { onToken, onError };
  const [width, setWidth] = useState(0);
  // If Google's script can't load or start (blocked, offline, "gis is not defined"), the button
  // just disappears: email sign-in still works, so there's nothing to report.
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!googleAvailable || !width) return;
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        if (cancelled || !ref.current) return;
        try {
          google.accounts.id.initialize({
            client_id: GOOGLE_WEB_CLIENT_ID,
            callback: ({ credential }: { credential?: string }) => {
              if (credential) handlers.current.onToken(credential).catch(() => {});
              else handlers.current.onError('Google sign-in was not completed');
            },
            ux_mode: 'popup',
          });
          google.accounts.id.renderButton(ref.current, {
            theme: 'filled_black',
            shape: 'pill',
            size: 'large',
            text: 'continue_with',
            logo_alignment: 'center',
            width: Math.min(Math.round(width), 400),
          });
        } catch {
          setFailed(true);
        }
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [width]);

  if (!googleAvailable || failed) return null;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ alignItems: 'center', minHeight: 44 }}>
      <View ref={(node) => { ref.current = node as unknown as HTMLElement | null; }} />
    </View>
  );
}
