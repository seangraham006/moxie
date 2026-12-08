import { useSyncExternalStore } from 'react';

/**
 * Whether the last request reached the server. Set by every API request, so it reflects the
 * server being reachable, not just the phone having a network.
 */
let online = true;
const listeners = new Set<() => void>();

export function setOnline(value: boolean) {
  if (value === online) return;
  online = value;
  listeners.forEach((l) => l());
}

export function isOnline(): boolean {
  return online;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, isOnline);
}
