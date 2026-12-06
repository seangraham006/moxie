import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { colors, glow, Label, nativeDriver, Squish } from './common';

/** One 1–5 button; pops and glows when it becomes the chosen value. */
function Cell({ n, label, selected, color, onPress }: {
  n: number;
  label: string;
  selected: boolean;
  color: string;
  onPress: () => void;
}) {
  const pop = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: selected ? 1 : 0, speed: 16, bounciness: 14, useNativeDriver: nativeDriver }).start();
  }, [selected, pop]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  return (
    <Squish
      onPress={onPress}
      accessibilityLabel={`${label} ${n}`}
      accessibilityState={{ selected }}
      containerStyle={{ flex: 1 }}
      style={[styles.cell, selected && { backgroundColor: color, borderColor: color, ...glow(color, 20) }]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Text style={[styles.cellText, selected && { color: colors.ink }]}>{n}</Text>
      </Animated.View>
    </Squish>
  );
}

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
        {[1, 2, 3, 4, 5].map((n) => (
          <Cell key={n} n={n} label={label} selected={value === n} color={color} onPress={() => onChange(n)} />
        ))}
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
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.input,
  },
  cellText: { fontSize: 19, fontWeight: '800', color: colors.text },
  legend: { flexDirection: 'row', justifyContent: 'space-between' },
  legendText: { fontSize: 12, color: colors.muted },
});
