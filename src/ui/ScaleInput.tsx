import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Label } from './common';

export function ScaleInput({
  label,
  lowLabel,
  highLabel,
  value,
  onChange,
  color = colors.primary,
}: {
  label: string;
  lowLabel: string;
  highLabel: string;
  value: number | null;
  onChange: (value: number) => void;
  color?: string;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <View style={styles.row}>
        {[1, 2, 3, 4, 5].map((n) => {
          const selected = value === n;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${n}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(n)}
              style={[styles.cell, selected && { backgroundColor: color, borderColor: color }]}
            >
              <Text style={[styles.cellText, selected && { color: '#fff' }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendText}>{lowLabel}</Text>
        <Text style={styles.legendText}>{highLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  cell: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  cellText: { fontSize: 18, fontWeight: '700', color: colors.text },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
  legendText: { fontSize: 12, color: colors.muted },
});
