import * as Updates from 'expo-updates';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { PRIVACY_URL } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { flushQueue, queuedCount } from '../../src/data/offlineQueue';
import { confirmAction } from '../../src/lib/confirm';
import { formatDateTime } from '../../src/lib/dates';
import { release } from '../../src/lib/release';
import { disableWidgets, enableWidgets } from '../../src/widgets/link';
import { Button, Card, colors, ErrorText, styles } from '../../src/ui/common';

function WidgetsCard() {
  // "Wanted" rather than the key itself: if the key was lost, the app is replacing it (see
  // repairWidgets), and the setting shouldn't look switched off meanwhile.
  const isOn = () => MoxieWidgets.wanted() || MoxieWidgets.isConfigured();
  const [enabled, setEnabled] = useState(isOn);
  // Tabs stay mounted, so re-read whenever Settings is shown.
  useFocusEffect(useCallback(() => setEnabled(isOn()), []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      if (enabled) await disableWidgets();
      else await enableWidgets();
      setEnabled(isOn());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Home-screen widgets" delay={120} accent={colors.series[2]}>
      <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 22 }}>
        Add the “Moxie energy” and “Moxie activity” widgets from your launcher’s widget picker.
        Enabling them gives the widgets their own key, which can only add new check-ins and
        activity entries (never read your data) and can be switched off here at any time.
      </Text>
      <Text style={{ fontSize: 15, fontWeight: '600', color: enabled ? colors.primary : colors.muted }}>
        {enabled ? 'Widgets are enabled' : 'Widgets are off'}
      </Text>
      <ErrorText message={error} />
      <Button
        title={enabled ? 'Disable widgets' : 'Enable widgets'}
        variant={enabled ? 'secondary' : 'primary'}
        onPress={toggle}
        busy={busy}
      />
    </Card>
  );
}


type Check = 'idle' | 'checking' | 'downloading' | 'upToDate' | 'failed';

const CHECK_TEXT: Record<Exclude<Check, 'idle'>, string> = {
  checking: 'Checking for updates…',
  downloading: 'Downloading the update; Moxie will restart in a moment…',
  upToDate:
    'You’re up to date. Releases that change native code (such as the widgets) need a new app ' +
    'build instead; the release summary on GitHub links to it.',
  failed: 'Couldn’t check for updates. Are you online?',
};

/** Which release is running, and a way to fetch an over-the-air update now. */
function VersionCard() {
  const [check, setCheck] = useState<Check>('idle');
  const fromUpdate = !Updates.isEmbeddedLaunch && Boolean(Updates.updateId);

  async function checkNow() {
    setCheck('checking');
    try {
      const { isAvailable } = await Updates.checkForUpdateAsync();
      if (!isAvailable) return setCheck('upToDate');
      setCheck('downloading');
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      setCheck('failed');
    }
  }

  const muted = { fontSize: 14, color: colors.muted, lineHeight: 20 } as const;
  return (
    <Card title="App version" delay={240} accent={colors.primary}>
      {release ? (
        <>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{release.title}</Text>
          <Text style={muted}>
            Released {formatDateTime(release.date)} · {release.commit.slice(0, 7)}
          </Text>
        </>
      ) : (
        <Text style={muted}>Development build: no release details.</Text>
      )}
      <Text style={muted}>
        {fromUpdate
          ? `Running an over-the-air update (${Updates.updateId?.slice(0, 8)}, downloaded ${
              Updates.createdAt ? formatDateTime(Updates.createdAt) : 'recently'
            }).`
          : 'Running the version built into the app.'}
      </Text>
      {check !== 'idle' && (
        <Text style={{ ...muted, color: check === 'failed' ? colors.danger : colors.text }}>{CHECK_TEXT[check]}</Text>
      )}
      {Updates.isEnabled && (
        <Button
          title="Check for updates"
          variant="secondary"
          onPress={checkNow}
          busy={check === 'checking' || check === 'downloading'}
        />
      )}
    </Card>
  );
}

/** The user's GDPR rights of access and portability: everything Moxie holds, as JSON. */
function YourDataCard() {
  const { exportData } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const json = await exportData();
      const name = `moxie-data-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = Object.assign(document.createElement('a'), { href: url, download: name });
        link.click();
        URL.revokeObjectURL(url);
      } else {
        // The share sheet can save it to Files or Drive, or send it by email.
        await Share.share({ title: name, message: json });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Your data" delay={300} accent={colors.series[0]}>
      <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 22 }}>
        Download a copy of everything Moxie holds about you: your account, check-ins, activities
        and logs, as a JSON file.
      </Text>
      <ErrorText message={error} />
      <Button title="Download my data" variant="secondary" onPress={download} busy={busy} />
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
        <Text style={{ fontSize: 15, color: colors.primary, fontWeight: '700' }}>Privacy policy</Text>
      </Pressable>
    </Card>
  );
}

/** Deleting the account takes two presses: the first explains what happens, the second does it. */
function DeleteAccountCard() {
  const { deleteAccount } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setBusy(false);
    }
  }

  const text = { fontSize: 15, color: colors.muted, lineHeight: 22 } as const;
  return (
    <Card title="Delete account" delay={360} accent={colors.danger}>
      {confirming ? (
        <>
          <Text style={{ ...text, color: colors.text }}>
            This permanently deletes your account and every check-in, activity log and custom
            activity in it, on every device and on the web. It can’t be undone.
          </Text>
          <ErrorText message={error} />
          <Button title="Yes, delete everything" variant="danger" onPress={confirm} busy={busy} />
          <Button title="Cancel" variant="secondary" onPress={() => setConfirming(false)} disabled={busy} />
        </>
      ) : (
        <>
          <Text style={text}>Permanently delete your account and all of your data.</Text>
          <Button title="Delete account" variant="danger" onPress={() => setConfirming(true)} />
        </>
      )}
    </Card>
  );
}

export default function SettingsScreen() {
  const { state, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  // Signing out deletes this device's offline queue: upload it first, or warn what would be lost.
  async function handleSignOut() {
    setSigningOut(true);
    try {
      await flushQueue().catch(() => 0);
      const n = queuedCount();
      if (n > 0) {
        const what = n === 1 ? '1 entry saved offline hasn’t' : `${n} entries saved offline haven’t`;
        const ok = await confirmAction(
          'Sign out?',
          `${what} been uploaded yet and will be deleted from this device.`,
          'Sign out',
        );
        if (!ok) return;
      }
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <Card title="Account" accent={colors.series[1]}>
          <Text style={{ fontSize: 16, color: colors.text }}>
            {state.status === 'signedIn' ? state.user.email : ''}
          </Text>
          <Button title="Sign out" variant="secondary" onPress={handleSignOut} busy={signingOut} />
        </Card>
        {MoxieWidgets.available && <WidgetsCard />}
        {Platform.OS !== 'web' && <VersionCard />}
        <YourDataCard />
        <DeleteAccountCard />
      </View>
    </ScrollView>
  );
}
