import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

export const colors = {
  primary: '#0f766e',
  primaryLight: '#ccfbf1',
  text: '#0f172a',
  muted: '#475569',
  border: '#cbd5e1',
  card: '#ffffff',
  background: '#f1f5f4',
  danger: '#b91c1c',
  mood: '#0f766e',
  fatigue: '#c2410c',
  series: ['#2563eb', '#9333ea', '#ca8a04', '#db2777', '#16a34a', '#0891b2', '#64748b'],
};

export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.card, style]}>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </View>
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
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled ? styles.buttonFilled : variant === 'danger' ? styles.buttonDanger : styles.buttonOutline,
        (pressed || busy || disabled) && { opacity: 0.6 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={filled ? '#fff' : colors.primary} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            { color: filled ? '#fff' : variant === 'danger' ? colors.danger : colors.primary },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  return message ? <Text style={styles.error}>{message}</Text> : null;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  label: { fontSize: 14, fontWeight: '600', color: colors.muted },
  button: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center' },
  buttonFilled: { backgroundColor: colors.primary },
  buttonOutline: { borderWidth: 1, borderColor: colors.primary },
  buttonDanger: { borderWidth: 1, borderColor: colors.danger },
  buttonText: { fontSize: 16, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: '#fff',
    color: colors.text,
  },
  screen: { padding: 16, alignItems: 'center' },
  column: { width: '100%', maxWidth: 760, gap: 16 },
});
