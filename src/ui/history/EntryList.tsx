import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActivityLog, ActivityType, CheckIn, Measure } from '../../api/tracking';
import { dayLabel, formatAmount, formatTime, startOfDay } from '../../lib/dates';
import { Button, Card, colors } from '../common';
import { Entry } from '../EditEntryModal';
import { describeEffect } from '../EnergyEffectInput';

const PAGE = 50;

export function describeEntry(entry: Entry): string {
  if (entry.kind === 'checkin') return `Energy ${entry.item.energy}`;
  const effect = describeEffect(entry.item.energy_effect);
  return `${entry.type?.name ?? 'Activity'} · ${formatAmount(entry.item.value, entry.item.unit)}${effect ? ' · ' + effect : ''}`;
}

export function EntryList({
  checkIns,
  logs,
  types,
  measureFor,
  loading,
  truncated,
  onOpen,
}: {
  checkIns: CheckIn[];
  logs: ActivityLog[];
  types: ActivityType[];
  measureFor: (type: ActivityType) => Measure | undefined;
  loading: boolean;
  truncated: boolean;
  onOpen: (entry: Entry) => void;
}) {
  const [shown, setShown] = useState(PAGE);

  const entries: Entry[] = useMemo(() => {
    const items: Entry[] = [
      ...checkIns.map((item): Entry => ({ kind: 'checkin', item })),
      ...logs.map((item): Entry => {
        const type = types.find((t) => t.id === item.activity_type_id);
        return { kind: 'log', item, type, measure: type ? measureFor(type) : undefined };
      }),
    ];
    return items.sort((a, b) => +new Date(b.item.recorded_at) - +new Date(a.item.recorded_at));
  }, [checkIns, logs, types, measureFor]);

  // Each day's average energy, for its heading.
  const dayAverages = useMemo(() => {
    const days = new Map<number, number[]>();
    for (const c of checkIns) {
      const day = startOfDay(new Date(c.recorded_at)).getTime();
      days.set(day, [...(days.get(day) ?? []), c.energy]);
    }
    return new Map([...days].map(([d, v]) => [d, v.reduce((a, b) => a + b, 0) / v.length]));
  }, [checkIns]);

  const visible = entries.slice(0, shown);
  let lastDay = -1;

  return (
    <Card title={`Entries (${entries.length})`} delay={240} accent={colors.series[3]}>
      {truncated && (
        <Text style={s.warn}>Showing the latest 2000 entries. Choose a shorter period to see the rest.</Text>
      )}
      {loading ? (
        <Text style={s.muted}>Loading…</Text>
      ) : entries.length === 0 ? (
        <Text style={s.muted}>Nothing logged in this period.</Text>
      ) : (
        <View>
        {visible.map((entry) => {
          const day = startOfDay(new Date(entry.item.recorded_at)).getTime();
          const heading = day !== lastDay;
          lastDay = day;
          const average = dayAverages.get(day);
          return (
            <View key={`${entry.kind}-${entry.item.id}`}>
              {heading && (
                <View style={s.dayRow}>
                  <Text style={s.day}>{dayLabel(day)}</Text>
                  {average !== undefined && <Text style={s.dayAvg}>energy {(Math.round(average * 10) / 10).toFixed(1)}</Text>}
                </View>
              )}
              <Pressable
                onPress={() => onOpen(entry)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${describeEntry(entry)}`}
                style={({ pressed }) => [s.entry, pressed && { backgroundColor: colors.input }]}
              >
                <Text style={s.entryText}>{describeEntry(entry)}</Text>
                <Text style={s.time}>{formatTime(entry.item.recorded_at)}</Text>
              </Pressable>
            </View>
          );
        })}
        </View>
      )}
      {!loading && entries.length > shown && (
        <Button title={`Show more (${entries.length - shown} left)`} variant="secondary" onPress={() => setShown(shown + PAGE)} />
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted },
  warn: { color: colors.energy, fontSize: 14, fontWeight: '600' },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 14, paddingBottom: 4 },
  day: { fontSize: 13, fontWeight: '800', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase' },
  dayAvg: { fontSize: 13, fontWeight: '700', color: colors.energy },
  entry: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  entryText: { fontSize: 15, color: colors.text, fontWeight: '600', flexShrink: 1 },
  time: { fontSize: 13, color: colors.muted },
});
