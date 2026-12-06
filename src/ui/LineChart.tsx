import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { colors } from './common';
import { Series } from '../lib/series';

const HEIGHT = 220;
const PAD = { left: 40, right: 12, top: 12, bottom: 28 };

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

export function LineChart({
  series,
  yMin = 0,
  yMax,
  yLabel,
  percent,
}: {
  series: Series[];
  yMin?: number;
  yMax?: number;
  yLabel?: string;
  percent?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const all = series.flatMap((s) => s.points);

  if (all.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No data in this period yet</Text>
      </View>
    );
  }

  const top = yMax ?? niceMax(Math.max(...all.map((p) => p.v)));
  const tMin = Math.min(...all.map((p) => p.t));
  const tMax = Math.max(...all.map((p) => p.t));
  const innerW = Math.max(width - PAD.left - PAD.right, 1);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (tMax === tMin ? innerW / 2 : ((t - tMin) / (tMax - tMin)) * innerW);
  const y = (v: number) => PAD.top + innerH - ((v - yMin) / (top - yMin)) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMin + f * (top - yMin));
  const fmt = (v: number) => (percent ? `${Math.round(v * 100)}%` : String(Math.round(v * 10) / 10));
  const date = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {ticks.map((v) => (
              <G key={v}>
                <Line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeWidth={1} />
                <SvgText x={PAD.left - 6} y={y(v) + 4} fontSize={11} fill={colors.muted} textAnchor="end">
                  {fmt(v)}
                </SvgText>
              </G>
            ))}
            <SvgText x={PAD.left} y={HEIGHT - 8} fontSize={11} fill={colors.muted} textAnchor="start">
              {date(tMin)}
            </SvgText>
            {tMax !== tMin && (
              <SvgText x={width - PAD.right} y={HEIGHT - 8} fontSize={11} fill={colors.muted} textAnchor="end">
                {date(tMax)}
              </SvgText>
            )}
            {series.map((s) => (
              <G key={s.id}>
                {s.points.length > 1 && (
                  <Polyline
                    points={s.points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                  />
                )}
                {s.points.map((p) => (
                  <Circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={3.5} fill={s.color} />
                ))}
              </G>
            ))}
          </Svg>
        )}
      </View>
      {yLabel ? <Text style={styles.axis}>{yLabel}</Text> : null}
      <View style={styles.legend}>
        {series.map((s) => (
          <View key={s.id} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: s.color }]} />
            <Text style={styles.legendText}>{s.name}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { height: 120, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.muted },
  axis: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontSize: 13, color: colors.text },
});
