import { clearRefreshToken, loadRefreshToken, saveRefreshToken } from '../auth/storage';
import { api, ApiError, request, TokenPair } from './client';
import { z } from 'zod';

type Session = { accessToken: string; expiresAt: number; refreshToken: string };

const EXPIRY_MARGIN_MS = 30_000;

let session: Session | null = null;
let inflight: Promise<Session> | null = null;
let onExpired: (() => void) | null = null;

function toSession(pair: TokenPair): Session {
  return {
    accessToken: pair.access_token,
    refreshToken: pair.refresh_token,
    expiresAt: Date.now() + pair.expires_in * 1000,
  };
}

export function setSession(pair: TokenPair | null) {
  session = pair ? toSession(pair) : null;
}

/**
 * Started offline: keeps the stored refresh token without an access token, so the first request
 * once the server is reachable refreshes the session (or signs out if the server rejects it).
 */
export function restoreOfflineSession(refreshToken: string) {
  session = { accessToken: '', expiresAt: 0, refreshToken };
}

export function setExpiredHandler(handler: (() => void) | null) {
  onExpired = handler;
}

// One refresh at a time: refresh tokens rotate, so concurrent use would look like theft.
function refresh(): Promise<Session> {
  if (!session) return Promise.reject(new ApiError(401, 'Not signed in'));
  inflight ??= (async () => {
    try {
      // Storage is the source of truth: another browser tab may already have rotated it.
      const refreshToken = (await loadRefreshToken()) ?? session!.refreshToken;
      const pair = await api.refresh(refreshToken);
      await saveRefreshToken(pair.refresh_token);
      session = toSession(pair);
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        session = null;
        await clearRefreshToken();
        onExpired?.();
      }
      throw error;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function authed<T>(
  path: string,
  schema: z.ZodType<T> | null,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!session) throw new ApiError(401, 'Not signed in');
  let current = session;
  if (current.expiresAt - Date.now() < EXPIRY_MARGIN_MS) current = await refresh();
  try {
    return await request(path, schema, { ...init, token: current.accessToken });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
    current = await refresh();
    return request(path, schema, { ...init, token: current.accessToken });
  }
}
