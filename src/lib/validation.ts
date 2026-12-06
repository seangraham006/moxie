import { Measure } from '../api/tracking';

/** Mirrors the server rules so mistakes are caught before a round trip. */
export function validateValue(
  measure: Measure,
  unit: string,
  text: string,
): { value: number } | { error: string } {
  const value = Number(text.trim().replace(',', '.'));
  if (!text.trim() || !Number.isFinite(value)) return { error: 'Enter a number' };
  if (measure.integer && !Number.isInteger(value)) return { error: 'Enter a whole number' };
  if (!measure.integer && value <= measure.min_value) return { error: 'Enter a value above 0' };
  if (measure.key === 'intensity' && (value < 1 || value > 5)) {
    return { error: 'Intensity is between 1 and 5' };
  }
  return { value };
}

export const MEASURE_EXAMPLES: Record<string, string> = {
  distance: 'cycling, swimming, hiking',
  duration: 'meditation, yoga, studying',
  intensity: 'effort or difficulty rated 1–5',
  count: 'reps, pages, glasses of water',
  weight: 'weight lifted, body weight',
  volume: 'water, coffee, other drinks',
  energy: 'calories burned or eaten',
};
