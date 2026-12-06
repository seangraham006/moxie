import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Platform } from 'react-native';
import { ScrollView, Text, View } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { useAuth } from '../../src/auth/AuthContext';
import { disableWidgets, enableWidgets } from '../../src/widgets/link';
import { Button, Card, colors, ErrorText, styles } from '../../src/ui/common';

function WidgetsCard() {
  const [enabled, setEnabled] = useState(MoxieWidgets.isConfigured());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      if (enabled) await disableWidgets();
      else await enableWidgets();
      setEnabled(MoxieWidgets.isConfigured());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Home-screen widgets" delay={120} accent={colors.series[2]}>
      <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 22 }}>
        Add the “Moxie check-in” and “Moxie activity” widgets from your launcher’s widget picker.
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

export default function SettingsScreen() {
  const { state, signOut } = useAuth();
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <Card title="Account" accent={colors.series[1]}>
          <Text style={{ fontSize: 16, color: colors.text }}>
            {state.status === 'signedIn' ? state.user.email : ''}
          </Text>
          <Button title="Sign out" variant="secondary" onPress={signOut} />
        </Card>
        {MoxieWidgets.available && <WidgetsCard />}
        {Platform.OS !== 'web' && (
          <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>
            {Updates.isEmbeddedLaunch || !Updates.updateId
              ? 'Version: built-in'
              : `Version: update ${Updates.updateId.slice(0, 8)} · ${Updates.createdAt?.toLocaleString() ?? ''}`}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
