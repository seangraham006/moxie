import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError } from '../src/api/client';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { useAuth } from '../src/auth/AuthContext';
import { GoogleButton, googleAvailable } from '../src/auth/GoogleButton';
import { colors, glow, nativeDriver, Reveal } from '../src/ui/common';

/** A little planet with a moon that keeps orbiting. */
function Logo() {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: nativeDriver }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={{ width: 84, height: 84, alignSelf: 'center' }}>
      <Svg width={84} height={84} style={{ position: 'absolute' }}>
        <Ellipse cx={42} cy={42} rx={38} ry={38} fill="none" stroke={colors.border} strokeWidth={1.5} strokeDasharray="3 6" />
        <Circle cx={42} cy={42} r={22} fill={colors.primary} />
        <Circle cx={52} cy={52} r={22} fill="#0b4f5c" opacity={0.55} />
        <Circle cx={35} cy={35} r={5} fill="#b9fff0" opacity={0.7} />
      </Svg>
      <Animated.View style={{ position: 'absolute', width: 84, height: 84, transform: [{ rotate }] }}>
        <View style={[{ position: 'absolute', left: 36, top: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.series[2] }, glow(colors.series[2], 12)]} />
      </Animated.View>
    </View>
  );
}

export default function SignInScreen() {
  const { signIn, register, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'register'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      await (isRegister ? register : signIn)(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong');
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Reveal style={{ width: '100%', maxWidth: 420 }}>
      <View style={styles.card}>
        <Logo />
        <Text style={styles.brand}>moxie</Text>
        <Text style={styles.title}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder={isRegister ? 'Password (10+ characters)' : 'Password'}
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonPressed]}
          onPress={submit}
        >
          {busy ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Text style={styles.buttonText}>{isRegister ? 'Create account' : 'Sign in'}</Text>
          )}
        </Pressable>
        {googleAvailable && (
          <>
            <View style={styles.divider}>
              <View style={styles.rule} />
              <Text style={styles.or}>or</Text>
              <View style={styles.rule} />
            </View>
            <GoogleButton
              onToken={async (idToken) => {
                setError(null);
                try {
                  await signInWithGoogle(idToken);
                } catch (e) {
                  setError(e instanceof ApiError ? e.message : 'Google sign-in failed');
                }
              }}
              onError={setError}
            />
          </>
        )}
        <Pressable
          onPress={() => {
            setMode(isRegister ? 'signIn' : 'register');
            setError(null);
          }}
        >
          <Text style={styles.link}>
            {isRegister ? 'Have an account? Sign in' : 'New here? Create an account'}
          </Text>
        </Pressable>
      </View>
      </Reveal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '100%',
    backgroundColor: colors.card,
    borderRadius: 28,
    padding: 28,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: '0px 20px 50px rgba(2, 4, 20, 0.6)',
  },
  brand: { fontSize: 34, fontWeight: '900', color: colors.text, textAlign: 'center', letterSpacing: 1 },
  title: { fontSize: 16, fontWeight: '600', color: colors.muted, textAlign: 'center', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colors.input,
    color: colors.text,
  },
  error: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    boxShadow: `0px 0px 18px ${colors.primary}66`,
  },
  buttonPressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  buttonText: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  link: { color: colors.primary, fontSize: 15, textAlign: 'center', fontWeight: '600' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  or: { color: colors.muted, fontSize: 13, fontWeight: '600' },
});
