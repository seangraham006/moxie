import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityLog, CheckIn, tracking } from '../../api/tracking';
import { useTracking } from '../../data/TrackingContext';
import { formatAmount, formatTime, relativeTime, startOfDay } from '../../lib/dates';
import { Card, colors } from '../common';
import { Prefill } from './ActivityCard';

/** Energy 1–5 as a colour from drained (muted red) to energised (the energy orange). */
const ENERGY_SHADES = ['#ff5c7a', '#ff7a66', '#ff8a4c', '#ffb04c', '#ffd24c'];

export function TodayStrip({ onRepeat }: { onRepeat: (prefill: Prefill) => void }) {
  const { types, entriesVersion } = useTracking();
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [last, setLast] = useState<CheckIn | null>(null);

  const load = useCallback(async () => {
    const since = startOfDay().toISOString();
    try {
      const [c, l, latest] = await Promise.all([
        tracking.checkIns(since),
        tracking.activityLogs(since),
        tracking.latestCheckIn(),
      ]);
      setCheckIns([...c].reverse());
      setLogs([...l].reverse());
      setLast(latest);
    } catch {
      // The strip is a summary; the forms below still work without it.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entriesVersion]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <Card title="Today" accent={colors.primary}>
      <Text style={s.muted}>
        {last ? `Last check-in ${relativeTime(last.recorded_at)}` : 'No check-ins yet'}
      </Text>
      {checkIns.length > 0 && (
        <View style={s.wrap}>
          {checkIns.map((c) => (
            <View key={c.id} style={s.dotItem} accessibilityLabel={`Energy ${c.energy} at ${formatTime(c.recorded_at)}`}>
              <View style={[s.dot, { backgroundColor: ENERGY_SHADES[c.energy - 1] }]}>
                <Text style={s.dotText}>{c.energy}</Text>
              </View>
              <Text style={s.time}>{formatTime(c.recorded_at)}</Text>
            </View>
          ))}
        </View>
      )}
      {logs.length > 0 && (
        <View style={s.wrap}>
          {logs.map((l) => {
            const name = types.find((t) => t.id === l.activity_type_id)?.name ?? 'Activity';
            const arrow = l.energy_effect === 1 ? ' ↑' : l.energy_effect === -1 ? ' ↓' : '';
            return (
              <Pressable
                key={l.id}
                accessibilityRole="button"
                accessibilityLabel={`Log ${name} again`}
                onPress={() => onRepeat({ typeId: l.activity_type_id, value: l.value, unit: l.unit, nonce: Date.now() })}
                style={s.chip}
              >
                <Text style={s.chipText}>
                  {name} · {formatAmount(l.value, l.unit)}
                  {arrow}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {logs.length > 0 && <Text style={s.hint}>Tap an activity to log it again.</Text>}
    </Card>
  );
}

const s = StyleSheet.create({
  muted: { fontSize: 14, color: colors.muted },
  hint: { fontSize: 12, color: colors.muted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dotItem: { alignItems: 'center', gap: 2 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  time: { fontSize: 11, color: colors.muted },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.input,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
});
