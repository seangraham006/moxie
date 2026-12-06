import stamp from '../release.json';

/**
 * Which release this JavaScript came from. src/release.json is committed empty and filled in by
 * the deploy pipeline (.github/workflows/deploy.yml) just before it builds an APK or publishes an
 * over-the-air update, so development builds show no release.
 */
export type Release = { commit: string; title: string; date: string };

export const release: Release | null =
  stamp.commit && stamp.title && stamp.date
    ? { commit: stamp.commit, title: stamp.title, date: stamp.date }
    : null;
