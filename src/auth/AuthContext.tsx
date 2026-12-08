import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { api, ApiError, isNetworkError, TokenPair, User, userSchema } from '../api/client';
import { authed, restoreOfflineSession, setExpiredHandler, setSession } from '../api/session';
import { clearQueue, flushQueue, setQueueUser } from '../data/offlineQueue';
import { clearTrackingCache } from '../data/trackingCache';
import { loadJson, removeKey, saveJson } from '../lib/localStore';
import { CONSENT_VERSION } from './consent';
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
  /** Re-reads the account from the server; also how the app notices it is back online. */
  refreshUser: () => Promise<void>;
  /** Records the user's explicit consent to storing their health data. */
  giveConsent: () => Promise<void>;
  /** Everything Moxie holds about the user, as pretty-printed JSON. */
  exportData: () => Promise<string>;
  /** Deletes the account and all its data on the server, then signs out on this device. */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** The signed-in account, kept on the device so Moxie can open (and queue entries) offline. */
const USER_KEY = 'moxie.user';

/** Forgets what this device keeps about the account, except entries not yet uploaded. */
async function forgetAccount() {
  await removeKey(USER_KEY).catch(() => {});
  await clearTrackingCache().catch(() => {});
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const establish = useCallback(async (tokens: TokenPair) => {
    await saveRefreshToken(tokens.refresh_token);
    setSession(tokens);
    const user = await authed('/auth/me', userSchema);
    await saveJson(USER_KEY, user).catch(() => {});
    setQueueUser(user.id);
    setState({ status: 'signedIn', user });
  }, []);

  // Queued entries belong to whoever is signed in (also set directly above, before the app's
  // screens mount, since their effects run before this one).
  const userId = state.status === 'signedIn' ? state.user.id : null;
  useEffect(() => setQueueUser(userId), [userId]);

  useEffect(() => {
    setExpiredHandler(() => {
      // The session was rejected by the server, so the widgets must stop working too.
      MoxieWidgets.clear();
      void forgetAccount();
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
        // Offline: open with the account saved last time; the session is refreshed once the
        // server is reachable again. Only a rejection from the server discards it.
        const cached = isNetworkError(error) ? await loadJson<User>(USER_KEY) : null;
        const user = cached ? userSchema.safeParse(cached) : null;
        if (user?.success) {
          restoreOfflineSession(stored);
          setQueueUser(user.data.id);
          return setState({ status: 'signedIn', user: user.data });
        }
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
        // Last chance to upload entries made offline; signing out deletes them from this device.
        await flushQueue().catch(() => {});
        await clearQueue().catch(() => {});
        await forgetAccount();
        const stored = await loadRefreshToken();
        await disableWidgets();
        await googleSignOut();
        await clearRefreshToken();
        setSession(null);
        setState({ status: 'signedOut' });
        if (stored) await api.logout(stored).catch(() => {});
      },
      refreshUser: async () => {
        const user = await authed('/auth/me', userSchema);
        await saveJson(USER_KEY, user).catch(() => {});
        setState((s) => (s.status === 'signedIn' ? { status: 'signedIn', user } : s));
      },
      giveConsent: async () => {
        const user = await authed('/auth/me/consent', userSchema, {
          body: { consent: true, version: CONSENT_VERSION },
        });
        await saveJson(USER_KEY, user).catch(() => {});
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
        await clearQueue().catch(() => {});
        await forgetAccount();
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
