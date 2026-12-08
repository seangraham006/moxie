import { Tabs, useIsFocused } from 'expo-router';
import { getHeaderTitle, Header } from 'expo-router/react-navigation';
import { ReactNode, useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { repairWidgets } from '../../src/widgets/link';
import { isOnline, useOnline } from '../../src/api/connectivity';
import { tracking } from '../../src/api/tracking';
import { useAuth } from '../../src/auth/AuthContext';
import { flushQueue, useQueuedCount } from '../../src/data/offlineQueue';
import { TrackingProvider, useTracking } from '../../src/data/TrackingContext';
import { colors } from '../../src/ui/common';
import { OfflineBanner } from '../../src/ui/OfflineBanner';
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

/** While offline or entries are waiting, how often to try the server again. */
const RECONNECT_MS = 20_000;

/**
 * On launch, whenever Moxie returns to the foreground (on the web: the tab becomes visible) and
 * when the server becomes reachable again: replaces the widgets' key if it was lost, uploads
 * entries queued offline (by the app and by the widgets), shows the newest check-in on the
 * widget (it may have been made on the web), then tells open screens to reload, since entries
 * may have been added from a widget or another device in the meantime.
 */
function ForegroundSync() {
  const { entriesChanged, reload } = useTracking();
  const { refreshUser } = useAuth();
  const online = useOnline();
  const queued = useQueuedCount();

  const sync = useRef<(returning: boolean) => Promise<void>>(async () => {});
  sync.current = async (returning: boolean) => {
    const uploaded = await flushQueue().catch(() => 0);
    if (MoxieWidgets.available) {
      await repairWidgets().catch(() => {});
      await MoxieWidgets.flush().catch(() => {});
      const latest = await tracking.latestCheckIn().catch(() => null);
      if (latest) MoxieWidgets.setLatest(latest.energy, Date.parse(latest.recorded_at));
    }
    // Screens load their own data on first open, so only a return (or an upload) needs a reload.
    if (returning) {
      void reload();
      void refreshUser().catch(() => {});
    }
    if (returning || uploaded > 0) entriesChanged();
  };

  useEffect(() => {
    void sync.current(false);
    const subscription = AppState.addEventListener('change', (s) => s === 'active' && void sync.current(true));
    return () => subscription.remove();
  }, []);

  // Offline: keep checking; any request that gets through marks Moxie online again. Online with
  // entries still waiting (an upload timed out or the server had an error): keep uploading.
  const waiting = !online || queued > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      if (!isOnline()) void refreshUser().catch(() => {});
      else void flushQueue().then((n) => n > 0 && entriesChanged()).catch(() => {});
    }, RECONNECT_MS);
    return () => clearInterval(timer);
  }, [waiting, refreshUser, entriesChanged]);

  // Back online: upload what was queued and reload everything.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) void sync.current(true);
    wasOnline.current = online;
  }, [online]);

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
              <OfflineBanner />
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
