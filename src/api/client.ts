import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { z } from 'zod';
import { setOnline } from './connectivity';

const tokenPairSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
});
const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  // When the user agreed to Moxie storing their health data; null until they have.
  health_consent_at: z.string().nullable().optional(),
  // Which wording of the consent screen they agreed to (src/auth/consent.ts); missing from
  // older APIs and accounts, meaning 1.
  health_consent_version: z.number().nullable().optional(),
});

export { userSchema };

export type TokenPair = z.infer<typeof tokenPairSchema>;
export type User = z.infer<typeof userSchema>;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The hosted API (Vercel). Release builds of the phone app use it, or staging's for Moxie Dev. */
export const PRODUCTION_API_URL = 'https://moxie-nu.vercel.app/api';
const HOSTED_API_URL: string = Constants.expoConfig?.extra?.apiUrl ?? PRODUCTION_API_URL;

/** The privacy policy on the site this build talks to (staging's for Moxie Dev). */
export const PRIVACY_URL =
  Platform.OS === 'web' ? '/privacy.html' : HOSTED_API_URL.replace(/\/api$/, '/privacy.html');

// 10.0.2.2 is the host machine as seen from the Android emulator.
const devUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';

// Release builds ignore EXPO_PUBLIC_API_URL, so a local .env pointing at localhost can never
// ship: the website calls the API on its own origin (Vercel serves both), and the phone app
// calls the hosted API (staging's in Moxie Dev, from app.config.ts). Development uses EXPO_PUBLIC_API_URL, falling back to a local backend.
function apiUrl(): string {
  if (!__DEV__) return Platform.OS === 'web' ? '/api' : HOSTED_API_URL;
  return process.env.EXPO_PUBLIC_API_URL ?? devUrl;
}
export const API_URL = apiUrl().replace(/\/$/, '');

/** React Native's Android networking has no timeouts, so a weak signal could hang a request for minutes. */
const TIMEOUT_MS = 15_000;

/** The request never reached the server, or no reply came back in time (status 0). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

export async function request<T>(
  path: string,
  schema: z.ZodType<T> | null,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    setOnline(false);
    throw new ApiError(0, 'Cannot reach the server');
  } finally {
    clearTimeout(timer);
  }
  setOnline(true);
  if (!response.ok) {
    let detail = 'Request failed';
    try {
      const data = await response.json();
      if (typeof data.detail === 'string') detail = data.detail;
      else if (response.status === 422) detail = 'Please check the details you entered';
    } catch {}
    throw new ApiError(response.status, detail);
  }
  return schema ? schema.parse(await response.json()) : (undefined as T);
}

export const api = {
  register: (email: string, password: string) =>
    request('/auth/register', tokenPairSchema, { body: { email, password } }),
  login: (email: string, password: string) =>
    request('/auth/login', tokenPairSchema, { body: { email, password } }),
  google: (idToken: string) =>
    request('/auth/google', tokenPairSchema, { body: { id_token: idToken } }),
  refresh: (refreshToken: string) =>
    request('/auth/refresh', tokenPairSchema, { body: { refresh_token: refreshToken } }),
  logout: (refreshToken: string) =>
    request('/auth/logout', null, { body: { refresh_token: refreshToken } }),
};
