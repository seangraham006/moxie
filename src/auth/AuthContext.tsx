import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { api, ApiError, TokenPair, User, userSchema } from '../api/client';
import { authed, setExpiredHandler, setSession } from '../api/session';
import { clearRefreshToken, loadRefreshToken, saveRefreshToken } from './storage';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { disableWidgets } from '../widgets/link';
import { googleSignOut } from './GoogleButton';

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User };

type AuthContextValue = {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Records the user's explicit consent to storing their health data. */
  giveConsent: () => Promise<void>;
  /** Everything Moxie holds about the user, as pretty-printed JSON. */
  exportData: () => Promise<string>;
  /** Deletes the account and all its data on the server, then signs out on this device. */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const establish = useCallback(async (tokens: TokenPair) => {
    await saveRefreshToken(tokens.refresh_token);
    setSession(tokens);
    const user = await authed('/auth/me', userSchema);
    setState({ status: 'signedIn', user });
  }, []);

  useEffect(() => {
    setExpiredHandler(() => {
      // The session was rejected by the server, so the widgets must stop working too.
      MoxieWidgets.clear();
      setState({ status: 'signedOut' });
    });
    return () => setExpiredHandler(null);
  }, []);

  useEffect(() => {
    (async () => {
      const stored = await loadRefreshToken();
      if (!stored) return setState({ status: 'signedOut' });
      try {
        await establish(await api.refresh(stored));
      } catch (error) {
        // Only discard the session if the server rejected it, not when offline.
        if (error instanceof ApiError && error.status === 401) await clearRefreshToken();
        setState({ status: 'signedOut' });
      }
    })();
  }, [establish]);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      signIn: async (email, password) => establish(await api.login(email, password)),
      register: async (email, password) => establish(await api.register(email, password)),
      signInWithGoogle: async (idToken) => establish(await api.google(idToken)),
      signOut: async () => {
        const stored = await loadRefreshToken();
        await disableWidgets();
        await googleSignOut();
        await clearRefreshToken();
        setSession(null);
        setState({ status: 'signedOut' });
        if (stored) await api.logout(stored).catch(() => {});
      },
      giveConsent: async () => {
        const user = await authed('/auth/me/consent', userSchema, { body: { consent: true } });
        setState({ status: 'signedIn', user });
      },
      exportData: async () => {
        const data = await authed('/auth/me/export', z.unknown());
        return JSON.stringify(data, null, 2);
      },
      deleteAccount: async () => {
        // Server first: if it fails, nothing on this device has changed and the user can retry.
        await authed('/auth/me', null, { method: 'DELETE' });
        // The server has already deleted the widget token, so only the device's copy is left.
        MoxieWidgets.clear();
        await googleSignOut();
        await clearRefreshToken();
        setSession(null);
        setState({ status: 'signedOut' });
      },
    }),
    [state, establish],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
