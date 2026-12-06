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
          <Text style={[styles.chipText, unit === value && { color: '#fff' }]}>{unit}</Text>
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
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.text },
  single: { fontSize: 16, color: colors.muted, paddingHorizontal: 6 },
});
