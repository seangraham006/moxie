import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Small JSON values kept on this device: Keystore-encrypted on Android, localStorage on the web
 * (which has no secure store). Used for what the app needs while offline.
 */
export async function loadJson<T>(key: string): Promise<T | null> {
  try {
    const raw =
      Platform.OS === 'web' ? (globalThis.localStorage?.getItem(key) ?? null) : await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function saveJson(key: string, value: unknown): Promise<void> {
  const raw = JSON.stringify(value);
  if (Platform.OS === 'web') globalThis.localStorage?.setItem(key, raw);
  else await SecureStore.setItemAsync(key, raw);
}

export async function removeKey(key: string): Promise<void> {
  if (Platform.OS === 'web') globalThis.localStorage?.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}

/** A random id for an entry, so uploading it twice (after a lost reply) saves it once. */
export function newClientId(): string {
  const c = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
