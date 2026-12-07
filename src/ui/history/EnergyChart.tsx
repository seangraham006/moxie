import { useMemo } from 'react';
import { CheckIn } from '../../api/tracking';
import { dailyAggregate, dailyRange, Point, Series } from '../../lib/series';
import { Card, colors } from '../common';
import { LineChart } from '../LineChart';

/** Daily average energy, with a faint band from each day's lowest to highest check-in. */
export function EnergyChart({ checkIns, days }: { checkIns: CheckIn[]; days: number }) {
  const { series, band } = useMemo(() => {
    const points: Point[] = checkIns
      .map((c) => ({ t: +new Date(c.recorded_at), v: c.energy }))
      .sort((a, b) => a.t - b.t);
    const out: Series[] = [{ id: 'energy', name: 'Daily average', color: colors.energy, points: dailyAggregate(points, 'mean') }];
    // Over a week there's room for every check-in too.
    if (days <= 7) out.push({ id: 'raw', name: 'Each check-in', color: colors.text, points, dotsOnly: true });
    return { series: out, band: { color: colors.energy, points: dailyRange(points) } };
  }, [checkIns, days]);

  return (
    <Card title="Energy" accent={colors.energy}>
      <LineChart series={series} band={band} yMin={1} yMax={5} yLabel="Energy (1–5): daily average, shaded from each day’s lowest to highest" />
    </Card>
  );
}
