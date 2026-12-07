import { Tabs, useIsFocused } from 'expo-router';
import { getHeaderTitle, Header } from 'expo-router/react-navigation';
import { ReactNode, useEffect } from 'react';
import { AppState, View } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { repairWidgets } from '../../src/widgets/link';
import { tracking } from '../../src/api/tracking';
import { TrackingProvider, useTracking } from '../../src/data/TrackingContext';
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

/**
 * On launch and whenever Moxie returns to the foreground (on the web: the tab becomes visible):
 * replaces the widgets' key if it was lost, uploads anything they queued offline, shows the newest check-in on the widget (it may
 * have been made on the web), then tells open screens to reload, since entries may have been
 * added from a widget or another device in the meantime.
 */
function ForegroundSync() {
  const { entriesChanged } = useTracking();
  useEffect(() => {
    const sync = async (returning: boolean) => {
      if (MoxieWidgets.available) {
        await repairWidgets().catch(() => {});
        await MoxieWidgets.flush().catch(() => {});
        const latest = await tracking.latestCheckIn().catch(() => null);
        if (latest) MoxieWidgets.setLatest(latest.energy, Date.parse(latest.recorded_at));
      }
      // Screens load their own data on first open, so only a return needs a reload.
      if (returning) entriesChanged();
    };
    void sync(false);
    const subscription = AppState.addEventListener('change', (s) => s === 'active' && void sync(true));
    return () => subscription.remove();
  }, [entriesChanged]);
  return null;
}

export default function AppLayout() {
  return (
    <TrackingProvider>
      <ForegroundSync />
      <Tabs
        screenLayout={({ children }) => <Scene>{children}</Scene>}
        screenOptions={({ route }) => ({
          // Headers sit outside screenLayout, so Scene can't hide them. Inactive tabs stay mounted
          // underneath, and their titles showed through the translucent header; keep only the
          // focused tab's header visible. It keeps its space, so nothing shifts on switching.
          header: ({ navigation, route: headerRoute, options, layout }) => (
            <View
              style={{ opacity: navigation.isFocused() ? 1 : 0 }}
              pointerEvents={navigation.isFocused() ? 'auto' : 'none'}
            >
              <Header {...options} layout={layout} title={getHeaderTitle(options, headerRoute.name)} />
            </View>
          ),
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
        <Tabs.Screen name="insights" options={{ title: 'Insights' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="activities" options={{ title: 'Activities' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </TrackingProvider>
  );
}
