import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { startOfDay } from '../../lib/dates';
import { colors, Label, styles as common } from '../common';

export type WhenKind = 'now' | '1h' | '3h' | 'today' | 'yesterday';
export type When = { kind: WhenKind; time: string };

export const NOW: When = { kind: 'now', time: '' };

const OPTIONS: { kind: WhenKind; label: string }[] = [
  { kind: 'now', label: 'Now' },
  { kind: '1h', label: '1 h ago' },
  { kind: '3h', label: '3 h ago' },
  { kind: 'today', label: 'Earlier today' },
  { kind: 'yesterday', label: 'Yesterday' },
];

/**
 * The moment to record, or undefined for "now" (the server's time). Returns an error message
 * for a time that doesn't parse or is in the future.
 */
export function resolveWhen(when: When, now = Date.now()): { at?: string } | { error: string } {
  if (when.kind === 'now') return {};
  if (when.kind === '1h') return { at: new Date(now - 3_600_000).toISOString() };
  if (when.kind === '3h') return { at: new Date(now - 3 * 3_600_000).toISOString() };
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(when.time.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return { error: 'Time must look like 14:30' };
  const day = startOfDay(now);
  if (when.kind === 'yesterday') day.setDate(day.getDate() - 1);
  day.setHours(Number(m[1]), Number(m[2]));
  if (day.getTime() > now) return { error: 'That time hasn’t happened yet' };
  return { at: day.toISOString() };
}

export function WhenPicker({ value, onChange }: { value: When; onChange: (value: When) => void }) {
  const needsTime = value.kind === 'today' || value.kind === 'yesterday';
  return (
    <View style={{ gap: 8 }}>
      <Label>When</Label>
      <View style={s.row}>
        {OPTIONS.map((o) => {
          const on = value.kind === o.kind;
          return (
            <Pressable
              key={o.kind}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange({ kind: o.kind, time: value.time })}
              style={[s.chip, on && s.chipOn]}
            >
              <Text style={[s.chipText, on && { color: colors.ink }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {needsTime && (
        <TextInput
          style={[common.input, { maxWidth: 160 }]}
          value={value.time}
          onChangeText={(time) => onChange({ ...value, time })}
          placeholder="HH:mm, e.g. 14:30"
          placeholderTextColor={colors.muted}
          keyboardType="numbers-and-punctuation"
          accessibilityLabel="Time"
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.input,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
});
