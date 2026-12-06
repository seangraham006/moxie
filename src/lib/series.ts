export type Point = { t: number; v: number };
export type Series = { id: string; name: string; color: string; points: Point[] };

export function localDayStart(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Collapses points into one per local day, sorted by time. */
export function dailyAggregate(points: Point[], mode: 'sum' | 'mean'): Point[] {
  const days = new Map<number, { total: number; count: number }>();
  for (const p of points) {
    const day = localDayStart(p.t);
    const entry = days.get(day) ?? { total: 0, count: 0 };
    entry.total += p.v;
    entry.count += 1;
    days.set(day, entry);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a - b)
    .map(([t, { total, count }]) => ({ t, v: mode === 'sum' ? total : total / count }));
}

export function scalePoints(points: Point[], max: number): Point[] {
  return max > 0 ? points.map((p) => ({ t: p.t, v: p.v / max })) : points;
}

export function seriesMax(points: Point[]): number {
  return points.reduce((m, p) => Math.max(m, p.v), 0);
}
