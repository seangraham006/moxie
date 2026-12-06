import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './common';

export function UnitPicker({
  units,
  value,
  onChange,
}: {
  units: string[];
  value: string;
  onChange: (unit: string) => void;
}) {
  if (units.length < 2) {
    return <Text style={styles.single}>{value === 'scale' ? '' : value}</Text>;
  }
  return (
    <View style={styles.row}>
      {units.map((unit) => (
        <Pressable
          key={unit}
          accessibilityRole="button"
          accessibilityState={{ selected: unit === value }}
          onPress={() => onChange(unit)}
          style={[styles.chip, unit === value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, unit === value && { color: colors.ink }]}>{unit}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.input,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary, boxShadow: `0px 0px 14px ${colors.primary}66` },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.text },
  single: { fontSize: 16, color: colors.muted, paddingHorizontal: 6 },
});
