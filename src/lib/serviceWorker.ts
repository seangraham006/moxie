import { Platform } from 'react-native';

/**
 * The website's service worker (dist/sw.js, built by scripts/write-service-worker.mjs) keeps
 * the site's files so it opens, and every tab loads, offline. Release web builds only: the
 * development server has no sw.js.
 */
export function registerServiceWorker() {
  if (Platform.OS !== 'web' || __DEV__) return;
  const sw = globalThis.navigator?.serviceWorker;
  if (!sw) return;
  sw.register('/sw.js').catch(() => {
    // Unsupported or blocked (e.g. private browsing): the site still works online.
  });
}
