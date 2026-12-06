import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { tracking } from '../../src/api/tracking';
import { TrackingProvider } from '../../src/data/TrackingContext';
import { colors } from '../../src/ui/common';

export default function AppLayout() {
  // On launch and whenever the app returns: upload entries the widgets saved while offline, then
  // show the newest check-in on the widget (it may have been made on the web).
  useEffect(() => {
    if (!MoxieWidgets.available) return;
    const flush = async () => {
      await MoxieWidgets.flush().catch(() => {});
      const latest = await tracking.latestCheckIn().catch(() => null);
      if (latest) {
        MoxieWidgets.setLatest(latest.mood, latest.mental_fatigue, Date.parse(latest.recorded_at));
      }
    };
    void flush();
    const subscription = AppState.addEventListener('change', (s) => s === 'active' && void flush());
    return () => subscription.remove();
  }, []);

  return (
    <TrackingProvider>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: '#ffffff',
          headerTitleStyle: { fontWeight: '700' },
          tabBarActiveTintColor: colors.primary,
          tabBarIcon: () => null,
          tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Log' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="activities" options={{ title: 'Activities' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </TrackingProvider>
  );
}
