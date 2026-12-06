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

type PlanetStyle = {
  id: string;
  light: string; // lit-side highlight
  base: string;
  dark: string; // night side
  glow: string; // atmosphere
  bands?: string[]; // gas-giant stripes
  craters?: boolean;
  ring?: string;
};

/**
 * A softly shaded sphere: radial lighting from the top left, a gradual night side, a thin
 * atmospheric rim and optional bands, craters and a fine multi-band ring.
 */
function Planet({ size, look }: { size: number; look: PlanetStyle }) {
  const r = size / 2;
  const pad = look.ring ? size * 0.6 : size * 0.25;
  const w = size + pad * 2;
  const c = w / 2;
  const id = look.id;
  const tilt = `rotate(-16 ${c} ${c})`;
  const ringBands = (front: boolean) =>
    look.ring ? (
      <G transform={tilt}>
        <G clipPath={front ? `url(#${id}front)` : undefined}>
          <Ellipse cx={c} cy={c} rx={r * 1.95} ry={r * 0.42} fill="none" stroke={look.ring} strokeWidth={size * 0.018} opacity={0.35} />
          <Ellipse cx={c} cy={c} rx={r * 1.75} ry={r * 0.37} fill="none" stroke={look.ring} strokeWidth={size * 0.05} opacity={0.55} />
          <Ellipse cx={c} cy={c} rx={r * 1.5} ry={r * 0.31} fill="none" stroke={look.ring} strokeWidth={size * 0.03} opacity={0.3} />
        </G>
      </G>
    ) : null;

  return (
    <Svg width={w} height={w}>
      <Defs>
        <RadialGradient id={`${id}sphere`} cx="0.36" cy="0.32" r="0.75" fx="0.3" fy="0.26">
          <Stop offset="0" stopColor={look.light} />
          <Stop offset="0.55" stopColor={look.base} />
          <Stop offset="1" stopColor={look.dark} />
        </RadialGradient>
        <RadialGradient id={`${id}night`} cx="0.85" cy="0.85" r="0.85">
          <Stop offset="0" stopColor="#05061a" stopOpacity={0.75} />
          <Stop offset="0.6" stopColor="#05061a" stopOpacity={0.25} />
          <Stop offset="1" stopColor="#05061a" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}halo`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0.66" stopColor={look.glow} stopOpacity={0.4} />
          <Stop offset="1" stopColor={look.glow} stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={`${id}clip`}>
          <Circle cx={c} cy={c} r={r} />
        </ClipPath>
        <ClipPath id={`${id}front`}>
          <Rect x={0} y={c} width={w} height={w / 2} />
        </ClipPath>
      </Defs>
      <Circle cx={c} cy={c} r={r * 1.45} fill={`url(#${id}halo)`} />
      {ringBands(false)}
      <Circle cx={c} cy={c} r={r} fill={`url(#${id}sphere)`} />
      <G clipPath={`url(#${id}clip)`}>
        {look.bands?.map((band, i) => (
          <Ellipse
            key={i}
            cx={c}
            cy={c - r * 0.62 + i * ((r * 1.3) / Math.max(look.bands!.length - 1, 1))}
            rx={r * 1.2}
            ry={r * (i % 2 ? 0.07 : 0.11)}
            fill={band}
            opacity={0.32}
            transform={`rotate(-8 ${c} ${c})`}
          />
        ))}
        {look.craters && (
          <>
            <Circle cx={c - r * 0.3} cy={c - r * 0.25} r={r * 0.16} fill={look.dark} opacity={0.35} />
            <Circle cx={c + r * 0.25} cy={c + r * 0.2} r={r * 0.1} fill={look.dark} opacity={0.3} />
            <Circle cx={c - r * 0.05} cy={c + r * 0.45} r={r * 0.07} fill={look.dark} opacity={0.3} />
          </>
        )}
        <Circle cx={c} cy={c} r={r} fill={`url(#${id}night)`} />
      </G>
      {/* Thin lit rim of atmosphere. */}
      <Circle cx={c} cy={c} r={r - 0.75} fill="none" stroke={look.glow} strokeWidth={1.5} opacity={0.35} />
      {ringBands(true)}
    </Svg>
  );
}

/** Loops 0 → 1 forever at a constant speed, starting part-way through so planets begin spread out. */
function useDrift(duration: number, phase: number) {
  const value = useRef(new Animated.Value(phase)).current;
  useEffect(() => {
    let stopped = false;
    const leg = (from: number) => {
      value.setValue(from);
      Animated.timing(value, {
        toValue: 1,
        duration: duration * (1 - from),
        easing: Easing.linear,
        useNativeDriver: nativeDriver,
      }).start(({ finished }) => finished && !stopped && leg(0));
    };
    leg(phase);
    return () => {
      stopped = true;
      value.stopAnimation();
    };
  }, [value, duration, phase]);
  return value;
}

/** Carries its child slowly across the sky from right to left, with a gentle bob. */
function Drifting({
  children,
  width,
  top,
  extent,
  duration,
  phase,
  bob = 10,
}: {
  children: React.ReactNode;
  width: number;
  top: number;
  extent: number;
  duration: number;
  phase: number;
  bob?: number;
}) {
  const x = useDrift(duration, phase);
  const b = useLoop(duration / 14, phase * 3000);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [width + 20, -extent - 20] });
  const translateY = b.interpolate({ inputRange: [0, 1], outputRange: [-bob / 2, bob / 2] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top, transform: [{ translateX }, { translateY }] }}>
      {children}
    </Animated.View>
  );
}

const SAMPLES = Array.from({ length: 25 }, (_, i) => i / 24);

/** A moon on a tilted elliptical orbit: drawn behind the planet for half the loop, in front for the rest. */
function OrbitingPlanet({ size, look, moonSize, period }: { size: number; look: PlanetStyle; moonSize: number; period: number }) {
  const t = useDrift(period, 0);
  const w = size * 1.5; // the planet's SVG box (no ring: size + 2 * 0.25 * size)
  const c = w / 2;
  const rx = size * 0.95;
  const ry = size * 0.28;
  const tiltRad = (-16 * Math.PI) / 180;
  const pos = (a: number) => {
    const ex = rx * Math.cos(a);
    const ey = ry * Math.sin(a);
    return { x: ex * Math.cos(tiltRad) - ey * Math.sin(tiltRad), y: ex * Math.sin(tiltRad) + ey * Math.cos(tiltRad) };
  };
  const angles = SAMPLES.map((s) => s * 2 * Math.PI);
  const translateX = t.interpolate({ inputRange: SAMPLES, outputRange: angles.map((a) => pos(a).x) });
  const translateY = t.interpolate({ inputRange: SAMPLES, outputRange: angles.map((a) => pos(a).y) });
  // sin(a) > 0 is the near side of the orbit.
  const front = t.interpolate({ inputRange: [0, 0.01, 0.49, 0.5, 1], outputRange: [1, 1, 1, 0, 0] });
  const back = t.interpolate({ inputRange: [0, 0.01, 0.49, 0.5, 1], outputRange: [0, 0, 0, 1, 1] });
  const scale = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 1.15, 1, 0.82, 1] });
  const moon = (opacity: Animated.AnimatedInterpolation<number>) => (
    <Animated.View
      style={{
        position: 'absolute',
        left: c - moonSize / 2,
        top: c - moonSize / 2,
        width: moonSize,
        height: moonSize,
        opacity,
        transform: [{ translateX }, { translateY }, { scale }],
      }}
    >
      <Svg width={moonSize} height={moonSize}>
        <Defs>
          <RadialGradient id="moonShade" cx="0.35" cy="0.3" r="0.8">
            <Stop offset="0" stopColor="#f4f1ff" />
            <Stop offset="0.6" stopColor="#b9b3d8" />
            <Stop offset="1" stopColor="#4a4670" />
          </RadialGradient>
        </Defs>
        <Circle cx={moonSize / 2} cy={moonSize / 2} r={moonSize / 2} fill="url(#moonShade)" />
      </Svg>
    </Animated.View>
  );
  return (
    <View style={{ width: w, height: w }}>
      {moon(back)}
      <View style={{ position: 'absolute' }}>
        <Planet size={size} look={look} />
      </View>
      {moon(front)}
    </View>
  );
}

const GIANT: PlanetStyle = {
  id: 'giant',
  light: '#ffe2b8',
  base: '#e59a62',
  dark: '#6b2f3a',
  glow: '#ffc994',
  bands: ['#fff1dc', '#a8574a', '#ffd9a8', '#8f3f45', '#ffe7c7', '#b3644f'],
  ring: '#ffd9a8',
};
const OCEAN: PlanetStyle = { id: 'ocean', light: '#b8fff1', base: '#25b9a4', dark: '#0b3a55', glow: '#6ff5da' };
const VIOLET: PlanetStyle = { id: 'violet', light: '#f1e6ff', base: '#a47dff', dark: '#43288f', glow: '#c4a3ff', craters: true };
const ICE: PlanetStyle = { id: 'ice', light: '#ffffff', base: '#9cc8ff', dark: '#2b3f86', glow: '#cfe4ff', bands: ['#ffffff', '#c7ddff', '#ffffff'] };
const ROSE: PlanetStyle = { id: 'rose', light: '#ffd1e6', base: '#ff6fae', dark: '#5b1450', glow: '#ff9cc8', craters: true };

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
  // Planet sizes follow the screen but stay sensible on phones and very wide monitors.
  const unit = Math.min(Math.max(width, 620), 1500);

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
          {/* Far, small worlds drift slowest; the near giant fastest, for a sense of depth. */}
          <Drifting width={width} top={height * 0.07} extent={unit * 0.05 * 1.5} duration={260000} phase={0.15}>
            <Planet size={unit * 0.05} look={ICE} />
          </Drifting>
          <Drifting width={width} top={height * 0.78} extent={unit * 0.035 * 1.5} duration={300000} phase={0.62} bob={6}>
            <Planet size={unit * 0.035} look={ROSE} />
          </Drifting>
          <Drifting width={width} top={height * 0.38} extent={unit * 0.075 * 1.5} duration={210000} phase={0.4}>
            <Planet size={unit * 0.075} look={VIOLET} />
          </Drifting>
          <Drifting width={width} top={height * 0.12} extent={unit * 0.13 * 1.5} duration={170000} phase={0.83} bob={14}>
            <OrbitingPlanet size={unit * 0.13} look={OCEAN} moonSize={unit * 0.028} period={14000} />
          </Drifting>
          <Drifting width={width} top={height * 0.5} extent={unit * 0.22 * 2.2} duration={140000} phase={0.3} bob={18}>
            <Planet size={unit * 0.22} look={GIANT} />
          </Drifting>
        </>
      )}
      {width === 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />}
    </View>
  );
}
