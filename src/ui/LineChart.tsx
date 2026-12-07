import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Polyline, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from './common';
import { Band, Series } from '../lib/series';

const HEIGHT = 220;
// SVG text defaults to a serif face on web; match the rest of the UI.
const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : undefined;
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
  band,
  hidden,
  onToggle,
}: {
  series: Series[];
  yMin?: number;
  yMax?: number;
  yLabel?: string;
  percent?: boolean;
  band?: Band;
  /** Series ids left out of the plot; their legend items stay, dimmed. */
  hidden?: Set<string>;
  /** Makes legend items tappable, to hide or show their series. */
  onToggle?: (id: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const legendSeries = series;
  series = hidden ? series.filter((s) => !hidden.has(s.id)) : series;
  const all = [...series.flatMap((s) => s.points), ...(band?.points.flatMap((p) => [{ t: p.t, v: p.max }]) ?? [])];

  // Draw the chart in from left to right whenever its data changes.
  const reveal = useRef(new Animated.Value(0)).current;
  const signature = series.map((s) => `${s.id}:${s.points.length}`).join('|');
  useEffect(() => {
    if (!width) return;
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // animates layout width
    }).start();
  }, [signature, width, reveal]);

  if (all.length === 0 && !legendSeries.some((s) => s.points.length)) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No data in this period yet</Text>
      </View>
    );
  }

  const top = yMax ?? niceMax(Math.max(0, ...all.map((p) => p.v)));
  const tMin = all.length ? Math.min(...all.map((p) => p.t)) : Date.now();
  const tMax = all.length ? Math.max(...all.map((p) => p.t)) : tMin;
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
          <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
            {ticks.map((v) => (
              <G key={v}>
                <Line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={colors.grid} strokeWidth={1} strokeDasharray="4 6" />
                <SvgText x={PAD.left - 6} y={y(v) + 4} fontSize={11} fontFamily={FONT} fill={colors.muted} textAnchor="end">
                  {fmt(v)}
                </SvgText>
              </G>
            ))}
            <SvgText x={PAD.left} y={HEIGHT - 8} fontSize={11} fontFamily={FONT} fill={colors.muted} textAnchor="start">
              {date(tMin)}
            </SvgText>
            {tMax !== tMin && (
              <SvgText x={width - PAD.right} y={HEIGHT - 8} fontSize={11} fontFamily={FONT} fill={colors.muted} textAnchor="end">
                {date(tMax)}
              </SvgText>
            )}
          </Svg>
        )}
        {width > 0 && (
          <Animated.View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              height: HEIGHT,
              overflow: 'hidden',
              width: reveal.interpolate({ inputRange: [0, 1], outputRange: [PAD.left, width] }),
            }}
          >
            <Svg width={width} height={HEIGHT}>
              <Defs>
                {series.map((s) => (
                  <LinearGradient key={s.id} id={`fill-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={s.color} stopOpacity={0.35} />
                    <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                  </LinearGradient>
                ))}
              </Defs>
              {band && band.points.length > 1 && (
                <Path
                  d={
                    band.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)},${y(p.max)}`).join(' ') +
                    ' ' +
                    [...band.points].reverse().map((p) => `L${x(p.t)},${y(p.min)}`).join(' ') +
                    ' Z'
                  }
                  fill={band.color}
                  fillOpacity={0.16}
                />
              )}
              {series.map((s) => {
                const line = s.points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ');
                const floor = y(yMin);
                return (
                  <G key={s.id}>
                    {/* A soft area fill only while few lines are shown, so busy charts stay legible. */}
                    {series.length <= 2 && !band && !s.dotsOnly && s.points.length > 1 && (
                      <Polygon
                        points={`${x(s.points[0].t)},${floor} ${line} ${x(s.points[s.points.length - 1].t)},${floor}`}
                        fill={`url(#fill-${s.id})`}
                      />
                    )}
                    {s.points.length > 1 && !s.dotsOnly && (
                      <>
                        <Polyline points={line} fill="none" stroke={s.color} strokeWidth={9} strokeOpacity={0.14} strokeLinejoin="round" strokeLinecap="round" />
                        <Polyline points={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                      </>
                    )}
                    {s.points.map((p) => (
                      <Circle
                        key={p.t}
                        cx={x(p.t)}
                        cy={y(p.v)}
                        r={s.dotsOnly ? 3 : 4}
                        fill={s.color}
                        fillOpacity={s.dotsOnly ? 0.55 : 1}
                        stroke={colors.cardSolid}
                        strokeWidth={s.dotsOnly ? 1 : 2}
                      />
                    ))}
                  </G>
                );
              })}
            </Svg>
          </Animated.View>
        )}
      </View>
      {yLabel ? <Text style={styles.axis}>{yLabel}</Text> : null}
      <View style={styles.legend}>
        {legendSeries.map((s) => {
          const off = hidden?.has(s.id) ?? false;
          const item = (
            <>
              <View style={[styles.swatch, { backgroundColor: off ? 'transparent' : s.color, borderColor: s.color }]} />
              <Text style={[styles.legendText, off && { color: colors.muted, textDecorationLine: 'line-through' }]}>{s.name}</Text>
            </>
          );
          return onToggle ? (
            <Pressable
              key={s.id}
              style={styles.legendItem}
              onPress={() => onToggle(s.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: !off }}
              accessibilityLabel={`${off ? 'Show' : 'Hide'} ${s.name}`}
            >
              {item}
            </Pressable>
          ) : (
            <View key={s.id} style={styles.legendItem}>
              {item}
            </View>
          );
        })}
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
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  legendText: { fontSize: 13, color: colors.text },
});
