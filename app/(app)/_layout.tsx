import { Tabs, useIsFocused } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { AppState, View } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { tracking } from '../../src/api/tracking';
import { TrackingProvider } from '../../src/data/TrackingContext';
import { colors } from '../../src/ui/common';
import { TabIcon } from '../../src/ui/TabIcon';

/**
 * Inactive tabs stay mounted underneath the active one. Scenes are transparent so the sky shows
 * through, which means unfocused ones must be hidden explicitly.
 */
function Scene({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return (
    <View style={{ flex: 1, display: focused ? 'flex' : 'none' }} pointerEvents={focused ? 'auto' : 'none'}>
      {children}
    </View>
  );
}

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
        screenLayout={({ children }) => <Scene>{children}</Scene>}
        screenOptions={({ route }) => ({
          headerStyle: { backgroundColor: 'rgba(11, 15, 51, 0.85)', borderBottomWidth: 0 },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800', fontSize: 22, letterSpacing: 0.3 },
          tabBarStyle: { backgroundColor: 'rgba(11, 15, 51, 0.92)', borderTopColor: colors.border },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={(route.name === 'index' ? 'log' : route.name) as 'log'} color={String(color)} focused={focused} />
          ),
          tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
          sceneStyle: { backgroundColor: 'transparent' },
        })}
      >
        <Tabs.Screen name="index" options={{ title: 'Log' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="activities" options={{ title: 'Activities' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </TrackingProvider>
  );
}
