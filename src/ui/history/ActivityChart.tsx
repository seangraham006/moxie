import { useMemo, useState } from 'react';
import { ActivityLog, ActivityType, CheckIn, Measure } from '../../api/tracking';
import { dailyAggregate, Point, scalePoints, Series, seriesMax } from '../../lib/series';
import { Card, colors } from '../common';
import { LineChart } from '../LineChart';
import { Select } from '../Select';

const COMPARE = 'compare';

export function ActivityChart({
  checkIns,
  logs,
  types,
  measureFor,
}: {
  checkIns: CheckIn[];
  logs: ActivityLog[];
  types: ActivityType[];
  measureFor: (type: ActivityType) => Measure | undefined;
}) {
  const [chartActivity, setChartActivity] = useState<string>(COMPARE);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const chart = useMemo(() => {
    const perType = (type: ActivityType): Point[] =>
      dailyAggregate(
        logs
          .filter((l) => l.activity_type_id === type.id)
          .map((l) => ({ t: +new Date(l.recorded_at), v: l.normalised_value })),
        type.measure === 'intensity' ? 'mean' : 'sum',
      );

    if (chartActivity !== COMPARE) {
      const type = types.find((t) => t.id === chartActivity);
      const measure = type ? measureFor(type) : undefined;
      const mean = type?.measure === 'intensity';
      return {
        series: type ? [{ id: type.id, name: type.name, color: colors.series[0], points: perType(type) }] : [],
        yLabel: measure ? `${mean ? 'Daily average' : 'Daily total'} (${measure.canonical_unit})` : undefined,
        percent: false,
      };
    }

    const energy = dailyAggregate(
      checkIns.map((c) => ({ t: +new Date(c.recorded_at), v: c.energy })),
      'mean',
    );
    const series: Series[] = [{ id: 'energy', name: 'Energy', color: colors.energy, points: scalePoints(energy, 5) }];
    types.forEach((type, i) => {
      if (type.hidden) return; // hidden activities stay out of the comparison
      const points = perType(type);
      if (!points.length) return;
      const max = type.measure === 'intensity' ? 5 : seriesMax(points);
      series.push({ id: type.id, name: type.name, color: colors.series[i % colors.series.length], points: scalePoints(points, max) });
    });
    return {
      series: series.filter((s) => s.points.length),
      yLabel: 'Each line scaled to its own maximum (energy and intensity out of 5). Tap a name to hide it.',
      percent: true,
    };
  }, [chartActivity, logs, checkIns, types, measureFor]);

  // Hide or show a line, always keeping at least one visible.
  function toggle(id: string) {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (chart.series.filter((s) => !next.has(s.id)).length > 1) next.add(id);
      return next;
    });
  }

  const compare = chartActivity === COMPARE;
  return (
    <Card title="Activity" delay={120} accent={colors.series[0]}>
      <Select
        value={chartActivity}
        onChange={setChartActivity}
        options={[
          { value: COMPARE, label: 'Compare everything', hint: 'Scaled so different units fit one graph' },
          ...types.filter((t) => !t.hidden || t.id === chartActivity).map((t) => ({ value: t.id, label: t.name })),
        ]}
      />
      <LineChart
        series={chart.series}
        yMin={0}
        yMax={chart.percent ? 1 : undefined}
        yLabel={chart.yLabel}
        percent={chart.percent}
        hidden={compare ? hidden : undefined}
        onToggle={compare ? toggle : undefined}
      />
    </Card>
  );
}
