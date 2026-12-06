/**
 * What counts as "native code" when deciding whether a change needs a new APK or can ship as
 * an over-the-air update (runtimeVersion policy "fingerprint").
 *
 * .gitignore only affects native builds in projects that commit android/ and ios/; Moxie
 * generates them at build time, so editing .gitignore must not strand installed apps.
 *
 * @type {import('expo/fingerprint').Config}
 */
const { DEFAULT_SOURCE_SKIPS, SourceSkips } = require('expo/fingerprint');

module.exports = {
  // Keep Expo's default skips and add .gitignore to them.
  sourceSkips: DEFAULT_SOURCE_SKIPS | SourceSkips.GitIgnore,
};
