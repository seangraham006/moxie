/**
 * The Google OAuth "Web application" client ID. It is public (it appears in every sign-in
 * request), and Android sign-in uses it too so that every ID token has the same audience.
 * Leave empty to hide Google sign-in.
 */
export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '384549552006-3lasaecih7madmlq2k0irf4h0uqq49u7.apps.googleusercontent.com';
