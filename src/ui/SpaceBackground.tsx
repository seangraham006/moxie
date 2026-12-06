import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, nativeDriver } from './common';

/** Deterministic pseudo-random numbers so the star field is the same on every render. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

type Star = { x: number; y: number; r: number; color: string };

function useLoop(duration: number, delay = 0, pingPong = true) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const forward = Animated.timing(value, {
      toValue: 1,
      duration,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: nativeDriver,
    });
    const back = Animated.timing(value, {
      toValue: 0,
      duration,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: nativeDriver,
    });
    const loop = Animated.loop(pingPong ? Animated.sequence([forward, back]) : forward);
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [value, duration, delay, pingPong]);
  return value;
}

/** One layer of stars that slowly brightens and dims; three out-of-phase layers make a twinkle. */
function StarLayer({ stars, duration, delay }: { stars: Star[]; duration: number; delay: number }) {
  const t = useLoop(duration, delay);
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      {stars.map((s, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: `${s.x * 100}%`,
            top: `${s.y * 100}%`,
            width: s.r * 2,
            height: s.r * 2,
            borderRadius: s.r,
            backgroundColor: s.color,
            boxShadow: s.r > 1.3 ? `0px 0px ${s.r * 4}px ${s.color}` : undefined,
          }}
        />
      ))}
    </Animated.View>
  );
}

/** A flat planet with a crescent shadow, in the style of a vector illustration. */
function Planet({
  size,
  base,
  light,
  shade,
  ring,
  spots,
}: {
  size: number;
  base: string;
  light: string;
  shade: string;
  ring?: string;
  spots?: boolean;
}) {
  const id = base.replace('#', 'p');
  const r = size / 2;
  const pad = ring ? size * 0.45 : 0;
  const w = size + pad * 2;
  return (
    <Svg width={w} height={w}>
      <Defs>
        <ClipPath id={`${id}clip`}>
          <Circle cx={w / 2} cy={w / 2} r={r} />
        </ClipPath>
        <ClipPath id={`${id}front`}>
          <Rect x={0} y={w / 2} width={w} height={w / 2} />
        </ClipPath>
        <LinearGradient id={`${id}grad`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} />
          <Stop offset="1" stopColor={base} />
        </LinearGradient>
      </Defs>
      {ring && (
        <Ellipse cx={w / 2} cy={w / 2} rx={r * 1.75} ry={r * 0.42} fill="none" stroke={ring} strokeWidth={size * 0.07} opacity={0.55} transform={`rotate(-18 ${w / 2} ${w / 2})`} />
      )}
      <G clipPath={`url(#${id}clip)`}>
        <Rect x={0} y={0} width={w} height={w} fill={`url(#${id}grad)`} />
        {spots && (
          <>
            <Circle cx={w / 2 - r * 0.35} cy={w / 2 - r * 0.2} r={r * 0.22} fill={light} opacity={0.5} />
            <Circle cx={w / 2 + r * 0.3} cy={w / 2 + r * 0.35} r={r * 0.14} fill={light} opacity={0.4} />
            <Circle cx={w / 2 + r * 0.05} cy={w / 2 - r * 0.55} r={r * 0.09} fill={light} opacity={0.45} />
          </>
        )}
        {/* Crescent shadow: a large offset circle in a darker tone. */}
        <Circle cx={w / 2 + r * 0.7} cy={w / 2 + r * 0.65} r={r * 1.05} fill={shade} opacity={0.55} />
      </G>
      {ring && (
        // Front half of the ring passes in front of the planet.
        <G transform={`rotate(-18 ${w / 2} ${w / 2})`}>
          <G clipPath={`url(#${id}front)`}>
            <Ellipse cx={w / 2} cy={w / 2} rx={r * 1.75} ry={r * 0.42} fill="none" stroke={ring} strokeWidth={size * 0.07} />
          </G>
        </G>
      )}
    </Svg>
  );
}

function Floating({ children, style, duration, distance, delay = 0 }: {
  children: React.ReactNode;
  style: object;
  duration: number;
  distance: number;
  delay?: number;
}) {
  const t = useLoop(duration, delay);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, distance] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style, { transform: [{ translateY }, { rotate }] }]}>
      {children}
    </Animated.View>
  );
}

/** A streak that crosses the sky every few seconds. */
function ShootingStar({ width, height }: { width: number; height: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(5200),
        Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [width * 0.15, width * 0.6] });
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [height * 0.08, height * 0.3] });
  const opacity = t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 120,
        height: 2,
        borderRadius: 1,
        backgroundColor: '#ffffff',
        boxShadow: '0px 0px 8px #bfe9ff',
        opacity,
        transform: [{ translateX }, { translateY }, { rotate: '24deg' }],
      }}
    />
  );
}

/** Animated night-sky backdrop shared by every screen. Purely decorative. */
export function SpaceBackground() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const layers = useMemo(() => {
    const rand = seeded(42);
    const tints = ['#ffffff', '#ffffff', '#cfe8ff', '#ffe8b0', '#e3d4ff'];
    const make = (n: number): Star[] =>
      Array.from({ length: n }, () => ({
        x: rand(),
        y: rand(),
        r: 0.6 + rand() * rand() * 1.8,
        color: tints[Math.floor(rand() * tints.length)],
      }));
    return [make(40), make(35), make(30)];
  }, []);

  const { width, height } = size;
  const big = Math.min(Math.max(width * 0.32, 150), 340);
  const small = big * 0.42;

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="sky" x1="0" y1="0" x2="0.3" y2="1">
                <Stop offset="0" stopColor="#0a0d2e" />
                <Stop offset="0.55" stopColor="#14124a" />
                <Stop offset="1" stopColor="#2a1450" />
              </LinearGradient>
              <RadialGradient id="nebulaBlue" cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor="#3fd0ff" stopOpacity={0.16} />
                <Stop offset="1" stopColor="#3fd0ff" stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="nebulaPink" cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor="#ff5ca8" stopOpacity={0.14} />
                <Stop offset="1" stopColor="#ff5ca8" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x={0} y={0} width={width} height={height} fill="url(#sky)" />
            {/* Soft nebula glows. */}
            <Circle cx={width * 0.85} cy={height * 0.2} r={Math.max(width, height) * 0.45} fill="url(#nebulaBlue)" />
            <Circle cx={width * 0.1} cy={height * 0.85} r={Math.max(width, height) * 0.5} fill="url(#nebulaPink)" />
          </Svg>
          <StarLayer stars={layers[0]} duration={2600} delay={0} />
          <StarLayer stars={layers[1]} duration={3400} delay={900} />
          <StarLayer stars={layers[2]} duration={4200} delay={1700} />
          <ShootingStar width={width} height={height} />
          <Floating style={{ right: -big * 0.35, bottom: -big * 0.15 }} duration={6000} distance={-14}>
            <Planet size={big} base="#c2307a" light="#ff6fae" shade="#5b1450" ring="#ffc94d" />
          </Floating>
          <Floating style={{ left: -small * 0.3, top: height * 0.12 }} duration={4800} distance={12} delay={600}>
            <Planet size={small} base="#1aa58f" light="#6ff5da" shade="#0b4f5c" spots />
          </Floating>
        </>
      )}
      {width === 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />}
    </View>
  );
}
