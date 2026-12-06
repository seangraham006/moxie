import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

/**
 * Checks for a new over-the-air update when the app starts and whenever it returns to the
 * foreground; if one is found it is downloaded and applied straight away. Updates only change
 * JavaScript and assets: native changes (such as the widgets) still need a new build.
 */
export function useOtaUpdates() {
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const { isAvailable } = await Updates.checkForUpdateAsync();
        if (isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {
        // Offline or the update server is unreachable: keep running the current version.
      } finally {
        running = false;
      }
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && void check());
    return () => subscription.remove();
  }, []);
}
