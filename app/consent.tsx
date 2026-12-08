import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { ApiError, PRIVACY_URL } from '../src/api/client';
import { useAuth } from '../src/auth/AuthContext';
import { agreedVersion } from '../src/auth/consent';
import { Button, colors, ErrorText, Reveal } from '../src/ui/common';

/**
 * Shown after sign-in until the user has agreed to the current wording (src/auth/consent.ts),
 * and again to anyone who agreed to an older one. Energy scores and activity logs are health data
 * under GDPR (article 9), which needs explicit, informed consent: an unticked box the user ticks
 * themselves, with what is stored and why in plain words, and a way to say no.
 */
export default function ConsentScreen() {
  const { state, giveConsent, signOut } = useAuth();
  // Agreed to an earlier wording: say what changed rather than greet them as new.
  const updated = state.status === 'signedIn' && agreedVersion(state.user) > 0;
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function agree() {
    setBusy(true);
    setError(null);
    try {
      await giveConsent();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy(false);
    }
  }

  const text = { fontSize: 15, color: colors.text, lineHeight: 22 } as const;
  const bullet = { ...text, color: colors.muted };
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, alignItems: 'center', justifyContent: 'center' }}>
      <Reveal style={{ width: '100%', maxWidth: 520 }}>
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 28,
            padding: 28,
            gap: 14,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Text style={{ fontSize: 24, fontWeight: '900', color: colors.text }}>
            {updated ? 'We’ve updated how Moxie uses your data' : 'Before you start'}
          </Text>
          {updated ? (
            <Text style={text}>
              Moxie now also analyses your entries to learn your patterns and predict your energy and
              habits. Because this uses health information in a new way, we need your permission
              again. Your entries are safe either way; nothing changes until you agree.
            </Text>
          ) : (
            <Text style={text}>
              Moxie stores what you record so you can see it on your phone and the web. Some of it
              counts as health information, so we need your permission first.
            </Text>
          )}
          <View style={{ gap: 6 }}>
            <Text style={bullet}>• Your energy scores, and when you recorded them</Text>
            <Text style={bullet}>• The activities you log, such as runs, weights and time spent reading, and whether each raised or lowered your energy</Text>
          </View>
          <Text style={text}>
            It’s used to show you your history and insights, and Moxie analyses it automatically to
            learn your energy and activity patterns and predict how your energy and habits may
            change. Your patterns are learned from your own data only, never pooled with other
            people’s, and the predictions are shown only to you. Your data is never sold or shared
            for advertising. You can download it or delete it, with your account, at any time in
            Settings.
          </Text>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
            <Text style={{ fontSize: 15, color: colors.primary, fontWeight: '700' }}>Read the privacy policy</Text>
          </Pressable>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: ticked }}
            onPress={() => setTicked((t) => !t)}
            style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                borderWidth: 2,
                borderColor: ticked ? colors.primary : colors.muted,
                backgroundColor: ticked ? colors.primary : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 1,
              }}
            >
              {ticked && <Text style={{ color: colors.ink, fontWeight: '900', fontSize: 15 }}>✓</Text>}
            </View>
            <Text style={{ ...text, flex: 1, fontWeight: '600' }}>
              I agree to Moxie storing and analysing my energy and activity data, including
              predicting my patterns, as described above.
            </Text>
          </Pressable>

          <ErrorText message={error} />
          <Button title="Agree and continue" onPress={agree} busy={busy} disabled={!ticked} />
          <Button title="Not now (sign out)" variant="secondary" onPress={signOut} disabled={busy} />
        </View>
      </Reveal>
    </ScrollView>
  );
}
