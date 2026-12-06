import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { TrackingProvider } from '../../src/data/TrackingContext';
import { colors } from '../../src/ui/common';

export default function AppLayout() {
  // Upload check-ins the widget saved while offline, on launch and whenever the app returns.
  useEffect(() => {
    if (!MoxieWidgets.available) return;
    const flush = () => void MoxieWidgets.flush().catch(() => {});
    flush();
    const subscription = AppState.addEventListener('change', (s) => s === 'active' && flush());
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
          tabBarLabelStyle: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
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
