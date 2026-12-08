import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json holds the real (production) app. APP_VARIANT=staging turns it into "Moxie Dev": a
 * separate app (its own package, so it installs next to Moxie) that talks to the staging site.
 * With APP_VARIANT unset this returns app.json unchanged, so production builds are unaffected.
 */
const STAGING_SITE = 'https://moxie-staging-three.vercel.app';

export default ({ config }: ConfigContext): ExpoConfig => {
  const base = config as ExpoConfig;
  if (process.env.APP_VARIANT !== 'staging') return base;

  return {
    ...base,
    name: 'Moxie Dev',
    scheme: 'moxie-dev',
    android: {
      ...base.android,
      package: 'app.moxietracker.dev',
      // A plain orange background instead of the night sky, to tell the two icons apart.
      adaptiveIcon: {
        ...base.android?.adaptiveIcon,
        backgroundImage: undefined,
        backgroundColor: '#c2501c',
      },
    },
    extra: { ...base.extra, apiUrl: `${STAGING_SITE}/api` },
  };
};
