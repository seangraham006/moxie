import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActivityInsight, Insights, tracking } from '../../src/api/tracking';
import { useTracking } from '../../src/data/TrackingContext';
import { Card, colors, ErrorText, styles as common } from '../../src/ui/common';
import { RangeSelect } from '../../src/ui/RangeSelect';

const RAISED = colors.primary;
const KEPT = colors.muted;
const LOWERED = colors.danger;

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${one(Math.abs(n))}`;

function Header({ data }: { data: Insights }) {
  const { average, previous_average } = data.overall;
  const change = average !== null && previous_average !== null ? average - previous_average : null;
  return (
    <Card title="Your energy" accent={colors.energy}>
      <View style={s.statRow}>
        <View style={s.stat}>
          <Text style={s.statValue}>{average === null ? '–' : one(average)}</Text>
          <Text style={s.statLabel}>average energy</Text>
          {change !== null && Math.abs(change) >= 0.05 && (
            <Text style={[s.change, { color: change > 0 ? RAISED : LOWERED }]}>
              {change > 0 ? '↑' : '↓'} {one(Math.abs(change))} vs the {data.days} days before
            </Text>
          )}
        </View>
        <View style={s.stat}>
          <Text style={s.statValue}>{data.streak.current}</Text>
          <Text style={s.statLabel}>day streak</Text>
          <Text style={s.muted}>Best: {data.streak.best} days</Text>
        </View>
      </View>
    </Card>
  );
}

/** Raised / kept / lowered as one stacked bar. */
function EffectBar({ a }: { a: ActivityInsight }) {
  if (!a.answered) return <Text style={s.muted}>No energy answers yet</Text>;
  const parts = [
    { n: a.raised, color: RAISED },
    { n: a.kept, color: KEPT },
    { n: a.lowered, color: LOWERED },
  ].filter((p) => p.n > 0);
  return (
    <View style={s.bar}>
      {parts.map((p, i) => (
        <View key={i} style={{ flex: p.n, backgroundColor: p.color }} />
      ))}
    </View>
  );
}

function ActivityRow({ a }: { a: ActivityInsight }) {
  return (
    <View style={s.row}>
      <View style={s.rowTop}>
        <Text style={s.rowName}>{a.name}</Text>
        {a.measured_lift !== null && (
          <View style={[s.chip, { borderColor: a.measured_lift >= 0 ? RAISED : LOWERED }]}>
            <Text style={[s.chipText, { color: a.measured_lift >= 0 ? RAISED : LOWERED }]}>
              {signed(a.measured_lift)} energy after
            </Text>
          </View>
        )}
      </View>
      <EffectBar a={a} />
      <Text style={s.muted}>
        {a.answered
          ? `More energy ${a.raised}× · no change ${a.kept}× · less ${a.lowered}×`
          : `${a.logs} logs`}
      </Text>
      {a.with_average !== null && a.without_average !== null && (
        <Text style={s.detail}>
          Energy {one(a.with_average)} on {a.name.toLowerCase()} days vs {one(a.without_average)} without
        </Text>
      )}
    </View>
  );
}

function ActivityGroup({ title, items, accent, delay }: { title: string; items: ActivityInsight[]; accent: string; delay: number }) {
  if (!items.length) return null;
  return (
    <Card title={title} accent={accent} delay={delay}>
      {items.map((a) => (
        <ActivityRow key={a.activity_type_id} a={a} />
      ))}
    </Card>
  );
}

function TimeOfDay({ data }: { data: Insights }) {
  const best = Math.max(...data.time_of_day.map((t) => t.average ?? 0));
  return (
    <Card title="Energy by time of day" accent={colors.series[3]} delay={240}>
      {data.time_of_day.map((t) => (
        <View key={t.key} style={s.todRow}>
          <Text style={s.todLabel}>{t.label}</Text>
          <View style={s.todTrack}>
            {t.average !== null && (
              <View
                style={[s.todFill, { width: `${(t.average / 5) * 100}%`, backgroundColor: t.average === best ? colors.energy : colors.series[3] }]}
              />
            )}
          </View>
          <Text style={s.todValue}>{t.average === null ? '–' : one(t.average)}</Text>
          <Text style={[s.muted, { width: 34, textAlign: 'right' }]}>{t.count}×</Text>
        </View>
      ))}
    </Card>
  );
}

export default function InsightsScreen() {
  const { entriesVersion } = useTracking();
  const [range, setRange] = useState('30');
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await tracking.insights(Number(range)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load insights');
    }
    // entriesVersion: reload after entries changed elsewhere (e.g. saved from a widget).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, entriesVersion]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const enough = data && data.progress.check_ins >= data.progress.needed;
  const gives = data?.activities.filter((a) => (a.net ?? 0) > 0) ?? [];
  const drains = data?.activities.filter((a) => (a.net ?? 0) < 0) ?? [];
  const neutral = data?.activities.filter((a) => (a.net ?? 0) === 0) ?? [];

  return (
    <ScrollView contentContainerStyle={common.screen}>
      <View style={common.column}>
        <RangeSelect value={range} onChange={setRange} />
        <ErrorText message={error} />
        {!data ? (
          !error && <Text style={s.muted}>Loading…</Text>
        ) : !enough ? (
          <Card title="Log a few more days to see patterns" accent={colors.energy}>
            <Text style={s.detail}>
              Insights appear after {data.progress.needed} check-ins in this period. You have{' '}
              {data.progress.check_ins} so far.
            </Text>
            <View style={s.track}>
              <View style={[s.trackFill, { width: `${Math.min(1, data.progress.check_ins / data.progress.needed) * 100}%` }]} />
            </View>
            <Text style={s.muted}>
              Activities show up here once you’ve logged one three times and said how it changed your energy.
            </Text>
          </Card>
        ) : (
          <>
            <Header data={data} />
            <ActivityGroup title="What gives you energy" items={gives} accent={RAISED} delay={120} />
            <ActivityGroup title="What drains you" items={drains} accent={LOWERED} delay={180} />
            <ActivityGroup title="No clear effect yet" items={neutral} accent={KEPT} delay={200} />
            {!data.activities.length && (
              <Card title="Activities" accent={colors.series[2]} delay={120}>
                <Text style={s.detail}>Log an activity three times in this period to see its effect on your energy.</Text>
              </Card>
            )}
            <TimeOfDay data={data} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  statRow: { flexDirection: 'row', gap: 16 },
  stat: { flex: 1, gap: 2 },
  statValue: { fontSize: 40, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 14, fontWeight: '700', color: colors.muted },
  change: { fontSize: 13, fontWeight: '700' },
  muted: { fontSize: 13, color: colors.muted },
  detail: { fontSize: 14, color: colors.text, lineHeight: 20 },
  row: { gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowName: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: 12, fontWeight: '700' },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.input },
  todRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  todLabel: { width: 82, fontSize: 14, color: colors.text, fontWeight: '600' },
  todTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.input, overflow: 'hidden' },
  todFill: { height: '100%', borderRadius: 6 },
  todValue: { width: 30, fontSize: 14, color: colors.text, fontWeight: '700', textAlign: 'right' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.input, overflow: 'hidden' },
  trackFill: { height: '100%', backgroundColor: colors.energy },
});
