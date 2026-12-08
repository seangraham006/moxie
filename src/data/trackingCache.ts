import type { ActivityType, Measure } from '../api/tracking';
import { loadJson, removeKey, saveJson } from '../lib/localStore';

/** The last activity list and measures, so the Log screen works offline. */
type Cached = { userId: string; types: ActivityType[]; measures: Measure[] };

const KEY = 'moxie.tracking_cache';

export async function loadTrackingCache(userId: string): Promise<Cached | null> {
  const cached = await loadJson<Cached>(KEY);
  return cached?.userId === userId && Array.isArray(cached.types) && Array.isArray(cached.measures) ? cached : null;
}

export function saveTrackingCache(cached: Cached): Promise<void> {
  return saveJson(KEY, cached);
}

export function clearTrackingCache(): Promise<void> {
  return removeKey(KEY);
}
