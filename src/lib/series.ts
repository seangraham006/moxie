export type Point = { t: number; v: number };
export type Series = {
  id: string;
  name: string;
  color: string;
  points: Point[];
  /** Draw only the dots, without a line (e.g. raw check-ins under a daily average). */
  dotsOnly?: boolean;
};
/** A shaded range under the lines, e.g. each day's lowest and highest energy. */
export type Band = { color: string; points: { t: number; min: number; max: number }[] };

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

/** Each local day's lowest and highest value, sorted by time. */
export function dailyRange(points: Point[]): Band['points'] {
  const days = new Map<number, { min: number; max: number }>();
  for (const p of points) {
    const day = localDayStart(p.t);
    const entry = days.get(day);
    days.set(day, entry ? { min: Math.min(entry.min, p.v), max: Math.max(entry.max, p.v) } : { min: p.v, max: p.v });
  }
  return [...days.entries()].sort(([a], [b]) => a - b).map(([t, r]) => ({ t, ...r }));
}
