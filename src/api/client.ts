import { Platform } from 'react-native';
import { z } from 'zod';

const tokenPairSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
});
const userSchema = z.object({ id: z.string(), email: z.string() });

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

// 10.0.2.2 is the host machine as seen from the Android emulator.
const defaultUrl = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? defaultUrl).replace(/\/$/, '');

async function request<T>(
  path: string,
  schema: z.ZodType<T> | null,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server');
  }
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
  refresh: (refreshToken: string) =>
    request('/auth/refresh', tokenPairSchema, { body: { refresh_token: refreshToken } }),
  logout: (refreshToken: string) =>
    request('/auth/logout', null, { body: { refresh_token: refreshToken } }),
  me: (accessToken: string) => request('/auth/me', userSchema, { token: accessToken }),
};
