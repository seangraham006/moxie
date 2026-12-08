import { useSyncExternalStore } from 'react';
import { ApiError, isNetworkError } from '../api/client';
import { isOnline } from '../api/connectivity';
import { authed } from '../api/session';
import { loadJson, newClientId, removeKey, saveJson } from '../lib/localStore';

/**
 * Check-ins and activity entries saved in the app while the server couldn't be reached. They
 * are kept on this device and uploaded on launch, on returning to the app and on reconnecting.
 * Each carries a client_id, so one that did reach the server before the reply was lost is
 * stored once. (The widgets keep their own queue in native code; see Sync.kt.)
 */
type Path = '/check-ins' | '/activity-logs';
type Item = {
  /** Also sent as client_id. */
  id: string;
  /** Whose entry it is: the queue survives an expired session, and someone else may sign in next. */
  userId: string;
  path: Path;
  body: Record<string, unknown> & { recorded_at: string };
};

const KEY = 'moxie.offline_queue';
/** The API accepts new entries up to 7 days old; keep a margin for the upload itself. */
const MAX_AGE_MS = 7 * 24 * 3_600_000 - 10 * 60_000;

let currentUser: string | null = null;
let items: Item[] = [];
let ready: Promise<void> | null = null;
let flushing: Promise<number> | null = null;
const listeners = new Set<() => void>();

function load(): Promise<void> {
  ready ??= loadJson<Item[]>(KEY).then((stored) => {
    items = Array.isArray(stored) ? stored : [];
    notify();
  });
  return ready;
}

function notify() {
  listeners.forEach((l) => l());
}

let writing: Promise<void> = Promise.resolve();

/** Updates the queue in memory at once; writes go one at a time, each storing the latest state. */
function persist(next: Item[]): Promise<void> {
  items = next;
  notify();
  writing = writing
    .catch(() => {})
    .then(() => (items.length ? saveJson(KEY, items) : removeKey(KEY)));
  return writing;
}

/** Set by AuthContext: entries are queued for, and only uploaded as, the signed-in user. */
export function setQueueUser(userId: string | null) {
  currentUser = userId;
  void load();
  notify();
}

/** Entries the signed-in user has waiting. */
export function queuedCount(): number {
  return items.filter((i) => i.userId === currentUser).length;
}

export function useQueuedCount(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      void load();
      return () => listeners.delete(l);
    },
    queuedCount,
    queuedCount,
  );
}

/**
 * Sends a new entry, or queues it if the server can't be reached. Known to be offline, it is
 * queued straight away instead of waiting for the request to fail.
 */
export async function saveOrQueue<T>(
  path: Path,
  body: Record<string, unknown> & { recorded_at?: string },
  send: (body: Record<string, unknown> & { client_id: string }) => Promise<T>,
): Promise<{ saved: T } | { queued: true }> {
  const withId = { ...body, client_id: newClientId() };
  if (isOnline()) {
    try {
      return { saved: await send(withId) };
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }
  if (!currentUser) throw new ApiError(401, 'Not signed in');
  await load();
  const { client_id, ...rest } = withId;
  // "Now" means when it was saved here, not when it reaches the server.
  const recorded_at = body.recorded_at ?? new Date().toISOString();
  await persist([...items, { id: client_id, userId: currentUser, path, body: { ...rest, recorded_at } }]);
  return { queued: true };
}

/**
 * Uploads the signed-in user's queued entries in order. Stops at the first one the server
 * can't take yet (offline, server error); drops ones it will never accept. Returns how many
 * were uploaded.
 */
export function flushQueue(): Promise<number> {
  flushing ??= (async () => {
    let sent = 0;
    try {
      await load();
      const user = currentUser;
      if (!user) return 0;
      // Someone else's entries can't be uploaded with this session; don't keep them either.
      if (items.some((i) => i.userId !== user)) await persist(items.filter((i) => i.userId === user));
      for (const item of [...items]) {
        if (currentUser !== user) break;
        const tooOld = Date.now() - Date.parse(item.body.recorded_at) > MAX_AGE_MS;
        if (!tooOld) {
          try {
            await authed(item.path, null, { body: { ...item.body, client_id: item.id } });
            sent++;
          } catch (e) {
            const status = e instanceof ApiError ? e.status : -1;
            const later = status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
            if (later || status === -1) break;
            // Any other 4xx: the server will never accept it, so don't let it block the rest.
          }
        }
        await persist(items.filter((i) => i.id !== item.id));
      }
    } finally {
      flushing = null;
    }
    return sent;
  })();
  return flushing;
}

/** Signing out or deleting the account removes everything personal, including unsent entries. */
export async function clearQueue(): Promise<void> {
  await load();
  await persist([]);
}
