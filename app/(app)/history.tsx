import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ActivityLog, CheckIn, tracking } from '../../src/api/tracking';
import { useTracking } from '../../src/data/TrackingContext';
import { ErrorText, styles } from '../../src/ui/common';
import { Entry, EditEntryModal } from '../../src/ui/EditEntryModal';
import { ActivityChart } from '../../src/ui/history/ActivityChart';
import { EnergyChart } from '../../src/ui/history/EnergyChart';
import { EntryList } from '../../src/ui/history/EntryList';
import { RangeSelect } from '../../src/ui/RangeSelect';

/** The API returns at most this many of each kind; reaching it means older entries are cut off. */
const LIMIT = 2000;

export default function HistoryScreen() {
  const { types, measureFor, entriesVersion, entriesChanged } = useTracking();
  const [range, setRange] = useState('30');
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - Number(range) * 86_400_000).toISOString();
    try {
      const [c, l] = await Promise.all([tracking.checkIns(since), tracking.activityLogs(since)]);
      setCheckIns(c);
      setLogs(l);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load history');
    } finally {
      setLoading(false);
    }
    // entriesVersion: refetch when entries changed elsewhere, e.g. from a home-screen widget.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, entriesVersion]);

  // Tabs stay mounted, so refetch whenever History regains focus or the range changes.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    setLoading(true);
  }, [range]);

  const changed = () => {
    setEditing(null);
    entriesChanged(); // reloads this screen, Insights and the Today strip
  };

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <RangeSelect value={range} onChange={setRange} />
        <ErrorText message={error} />
        <EnergyChart checkIns={checkIns} days={Number(range)} />
        <ActivityChart checkIns={checkIns} logs={logs} types={types} measureFor={measureFor} />
        <EntryList
          key={range}
          checkIns={checkIns}
          logs={logs}
          types={types}
          measureFor={measureFor}
          loading={loading}
          truncated={checkIns.length >= LIMIT || logs.length >= LIMIT}
          onOpen={setEditing}
        />
      </View>
      {editing && (
        <EditEntryModal entry={editing} onClose={() => setEditing(null)} onSaved={changed} onDeleted={changed} />
      )}
    </ScrollView>
  );
}
