import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ActivityLog, CheckIn, tracking } from '../../src/api/tracking';
import { useTracking } from '../../src/data/TrackingContext';
import { confirmAction } from '../../src/lib/confirm';
import { formatDateTime, formatNumber } from '../../src/lib/dates';
import { dailyAggregate, Point, scalePoints, seriesMax, Series } from '../../src/lib/series';
import { Button, Card, colors, ErrorText, styles } from '../../src/ui/common';
import { Entry, EditEntryModal } from '../../src/ui/EditEntryModal';
import { LineChart } from '../../src/ui/LineChart';
import { Select } from '../../src/ui/Select';

const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
];
const COMPARE = 'compare';

export default function HistoryScreen() {
  const { types, measureFor, entriesVersion } = useTracking();
  const [range, setRange] = useState('30');
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [chartActivity, setChartActivity] = useState<string>(COMPARE);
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

  const moodSeries: Series[] = useMemo(() => {
    const sorted = [...checkIns].sort((a, b) => +new Date(a.recorded_at) - +new Date(b.recorded_at));
    const pts = (pick: (c: CheckIn) => number): Point[] =>
      sorted.map((c) => ({ t: +new Date(c.recorded_at), v: pick(c) }));
    return [
      { id: 'mood', name: 'Mood', color: colors.mood, points: pts((c) => c.mood) },
      { id: 'fatigue', name: 'Mental fatigue', color: colors.fatigue, points: pts((c) => c.mental_fatigue) },
    ];
  }, [checkIns]);

  const activityChart = useMemo(() => {
    const perType = (typeId: string): Point[] => {
      const type = types.find((t) => t.id === typeId);
      const points = logs
        .filter((l) => l.activity_type_id === typeId)
        .map((l) => ({ t: +new Date(l.recorded_at), v: l.normalised_value }));
      return dailyAggregate(points, type?.measure === 'intensity' ? 'mean' : 'sum');
    };

    if (chartActivity !== COMPARE) {
      const type = types.find((t) => t.id === chartActivity);
      const measure = type ? measureFor(type) : undefined;
      const mean = type?.measure === 'intensity';
      return {
        series: type ? [{ id: type.id, name: type.name, color: colors.series[0], points: perType(type.id) }] : [],
        yLabel: measure ? `${mean ? 'Daily average' : 'Daily total'} (${measure.canonical_unit})` : undefined,
        percent: false,
      };
    }

    const series: Series[] = [];
    const meanDaily = (s: Series): Series => ({ ...s, points: scalePoints(dailyAggregate(s.points, 'mean'), 5) });
    series.push(...moodSeries.map(meanDaily));
    types.forEach((type, i) => {
      const points = perType(type.id);
      if (!points.length) return;
      const max = type.measure === 'intensity' ? 5 : seriesMax(points);
      series.push({
        id: type.id,
        name: type.name,
        color: colors.series[i % colors.series.length],
        points: scalePoints(points, max),
      });
    });
    return {
      series: series.filter((s) => s.points.length),
      yLabel: 'Each line scaled to its own maximum (mood, fatigue and intensity out of 5)',
      percent: true,
    };
  }, [chartActivity, logs, types, moodSeries, measureFor]);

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

  async function remove(entry: Entry) {
    const what = entry.kind === 'checkin' ? 'this check-in' : `this ${entry.type?.name ?? 'activity'} entry`;
    if (!(await confirmAction('Delete entry?', `Permanently delete ${what}?`))) return;
    try {
      if (entry.kind === 'checkin') await tracking.deleteCheckIn(entry.item.id);
      else await tracking.deleteActivityLog(entry.item.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete');
    }
  }

  const describe = (entry: Entry) =>
    entry.kind === 'checkin'
      ? `Check-in · mood ${entry.item.mood}, fatigue ${entry.item.mental_fatigue}`
      : `${entry.type?.name ?? 'Activity'} · ${formatNumber(entry.item.value)}${entry.item.unit === 'scale' ? ' / 5' : ' ' + entry.item.unit}`;

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <Select value={range} options={RANGES} onChange={setRange} />
        <ErrorText message={error} />

        <Card title="Mood & mental fatigue" accent={colors.mood}>
          <LineChart series={moodSeries} yMin={1} yMax={5} yLabel="Score (1–5), every check-in" />
        </Card>

        <Card title="Activity" delay={120} accent={colors.series[0]}>
          <Select
            value={chartActivity}
            onChange={setChartActivity}
            options={[
              { value: COMPARE, label: 'Compare everything', hint: 'Scaled so different units fit one graph' },
              ...types.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
          <LineChart series={activityChart.series} yMin={0} yMax={activityChart.percent ? 1 : undefined} yLabel={activityChart.yLabel} percent={activityChart.percent} />
        </Card>

        <Card title={`Entries (${entries.length})`} delay={240} accent={colors.series[3]}>
          {loading ? (
            <Text style={{ color: colors.muted }}>Loading…</Text>
          ) : entries.length === 0 ? (
            <Text style={{ color: colors.muted }}>Nothing logged in this period.</Text>
          ) : (
            entries.map((entry) => (
              <View
                key={`${entry.kind}-${entry.item.id}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  paddingVertical: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ flexShrink: 1 }}>
                  <Text style={{ fontSize: 15, color: colors.text, fontWeight: '600' }}>{describe(entry)}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>{formatDateTime(entry.item.recorded_at)}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title="Edit" variant="secondary" onPress={() => setEditing(entry)} />
                  <Button title="Delete" variant="danger" onPress={() => remove(entry)} />
                </View>
              </View>
            ))
          )}
        </Card>
      </View>
      {editing && (
        <EditEntryModal
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </ScrollView>
  );
}
