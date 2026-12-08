import { Text, View } from 'react-native';
import { useOnline } from '../api/connectivity';
import { useQueuedCount } from '../data/offlineQueue';
import { colors } from './common';

/** A pink strip under the header while the server can't be reached or entries are waiting. */
export function OfflineBanner() {
  const online = useOnline();
  const queued = useQueuedCount();
  if (online && queued === 0) return null;
  const waiting = queued === 1 ? '1 entry in the offline queue' : `${queued} entries in the offline queue`;
  const message = online
    ? `${waiting}, uploading…`
    : queued > 0
      ? `Offline · ${waiting}; ${queued === 1 ? 'it uploads' : 'they upload'} when you’re back online`
      : 'Offline · new entries go to the offline queue and upload when you’re back online';
  return (
    <View
      accessibilityRole="alert"
      style={{ backgroundColor: '#2c1540', paddingVertical: 6, paddingHorizontal: 16 }}
    >
      <Text style={{ color: colors.offline, fontSize: 13, fontWeight: '700' }}>{message}</Text>
    </View>
  );
}
