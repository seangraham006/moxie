import { ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

/**
 * Night-sky palette: deep indigo space, flat bright accents that glow against it.
 * Accent fills carry dark "ink" text rather than white, which keeps them readable.
 */
export const colors = {
  primary: '#4ee6c8',
  primaryLight: 'rgba(78, 230, 200, 0.16)',
  ink: '#0a0d2e',
  text: '#eef1ff',
  muted: '#9aa3d6',
  border: 'rgba(160, 170, 255, 0.18)',
  grid: 'rgba(160, 170, 255, 0.12)',
  card: 'rgba(22, 26, 72, 0.86)',
  cardSolid: '#161a48',
  input: 'rgba(8, 10, 36, 0.55)',
  background: '#0a0d2e',
  chrome: '#0b0f33',
  danger: '#ff5c7a',
  /** Offline: entries waiting on this device to be uploaded. */
  offline: '#ff7ac8',
  offlineLight: 'rgba(255, 122, 200, 0.16)',
  mood: '#4ee6c8',
  energy: '#ff8a4c',
  series: ['#5b8cff', '#b46bff', '#ffc94d', '#ff5ca8', '#5ee38f', '#3fd0ff', '#a0a8d0'],
};

/** The native driver is unavailable on web; animations still run there on the JS thread. */
export const nativeDriver = Platform.OS !== 'web';

export const glow = (color: string, radius = 18): ViewStyle => ({
  boxShadow: `0px 0px ${radius}px ${color}66`,
});

/** Fades and floats its children into place once, optionally after a delay (for staggering). */
export function Reveal({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: ViewStyle }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 520,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [progress, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function Card({
  title,
  children,
  style,
  delay = 0,
  accent = colors.primary,
}: {
  title?: string;
  children: ReactNode;
  style?: ViewStyle;
  delay?: number;
  accent?: string;
}) {
  return (
    <Reveal delay={delay}>
      <View style={[styles.card, style]}>
        {title ? (
          <View style={styles.cardHeader}>
            <View style={[styles.cardDot, { backgroundColor: accent }, glow(accent, 10)]} />
            <Text style={styles.cardTitle}>{title}</Text>
          </View>
        ) : null}
        {children}
      </View>
    </Reveal>
  );
}

/** Springs down a little while pressed, like a squishy flat-shaded button. */
export function Squish({
  children,
  onPress,
  disabled,
  style,
  containerStyle,
  accessibilityLabel,
  accessibilityState,
}: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle | (ViewStyle | false)[];
  containerStyle?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean };
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(scale, { toValue: value, speed: 40, bounciness: 10, useNativeDriver: nativeDriver }).start();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => to(0.94)}
      onPressOut={() => to(1)}
      style={containerStyle}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  busy,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const filled = variant === 'primary';
  const tint = variant === 'danger' ? colors.danger : colors.primary;
  const scale = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(scale, { toValue: value, speed: 40, bounciness: 10, useNativeDriver: nativeDriver }).start();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
    >
      <Animated.View
        style={[
          styles.button,
          filled ? [styles.buttonFilled, glow(colors.primary, 16)] : { borderWidth: 1.5, borderColor: tint },
          (busy || disabled) && { opacity: 0.55 },
          { transform: [{ scale }] },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={filled ? colors.ink : tint} />
        ) : (
          <Text style={[styles.buttonText, { color: filled ? colors.ink : tint }]}>{title}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  return message ? <Text style={styles.error}>{message}</Text> : null;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

/** A confirmation line that pops in each time its text changes. */
export function SavedText({ message }: { message: string | null }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!message) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: nativeDriver }).start();
  }, [message, pop]);
  if (!message) return null;
  return (
    <Animated.View
      style={[
        styles.saved,
        { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
      ]}
    >
      <Text style={styles.savedText}>✦ {message}</Text>
    </Animated.View>
  );
}

/** Pink: the entry is kept on this device and will be uploaded once the server is reachable. */
export function QueuedText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={[styles.saved, { backgroundColor: colors.offlineLight }]}>
      <Text style={[styles.savedText, { color: colors.offline }]}>⇡ {message}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: '0px 12px 32px rgba(2, 4, 20, 0.55)',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardDot: { width: 10, height: 10, borderRadius: 5 },
  cardTitle: { fontSize: 19, fontWeight: '800', color: colors.text, letterSpacing: 0.2 },
  label: { fontSize: 13, fontWeight: '700', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase' },
  button: { borderRadius: 999, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
  buttonFilled: { backgroundColor: colors.primary },
  buttonText: { fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  error: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  saved: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  savedText: { color: colors.primary, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colors.input,
    color: colors.text,
  },
  screen: { padding: 16, paddingBottom: 40, alignItems: 'center' },
  column: { width: '100%', maxWidth: 760, gap: 18 },
});
