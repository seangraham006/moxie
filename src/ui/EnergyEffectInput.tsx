import { StyleSheet, Text, View } from 'react-native';
import { colors, glow, Label, Squish } from './common';

/** How an activity changed the user's energy: -1 lowered it, 0 no difference, 1 raised it. */
export type EnergyEffect = -1 | 0 | 1;

export const EFFECT_OPTIONS: { value: EnergyEffect; label: string; short: string }[] = [
  { value: -1, label: '↓ Less energy', short: 'energy ↓' },
  { value: 0, label: 'No change', short: 'energy unchanged' },
  { value: 1, label: '↑ More energy', short: 'energy ↑' },
];

export const describeEffect = (effect: number | null | undefined) =>
  EFFECT_OPTIONS.find((o) => o.value === effect)?.short ?? null;

export function EnergyEffectInput({
  value,
  onChange,
}: {
  value: EnergyEffect | null;
  onChange: (value: EnergyEffect) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Label>How did it change your energy?</Label>
      <View style={styles.row}>
        {EFFECT_OPTIONS.map((o) => {
          const selected = value === o.value;
          return (
            <Squish
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityLabel={o.label}
              accessibilityState={{ selected }}
              containerStyle={{ flex: 1 }}
              style={[styles.cell, selected && { backgroundColor: colors.energy, borderColor: colors.energy, ...glow(colors.energy, 20) }]}
            >
              <Text style={[styles.text, selected && { color: colors.ink }]} numberOfLines={1}>{o.label}</Text>
            </Squish>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  cell: {
    height: 50,
    paddingHorizontal: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.input,
  },
  text: { fontSize: 14, fontWeight: '700', color: colors.text },
});
