import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import { hasCurrentConsent } from '../src/auth/consent';
import { registerServiceWorker } from '../src/lib/serviceWorker';
import { useOtaUpdates } from '../src/lib/useOtaUpdates';
import { colors } from '../src/ui/common';
import { SpaceBackground } from '../src/ui/SpaceBackground';

// Transparent navigator backgrounds let the animated sky show behind every screen.
const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: 'transparent',
    card: colors.chrome,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

function Routes() {
  const { state } = useAuth();

  if (state.status === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.chrome },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800' },
        contentStyle: { backgroundColor: 'transparent' },
      }}
    >
      {/* Health data needs explicit consent (GDPR article 9) to the current wording before the
          app can be used; anyone who agreed to an older one is asked again. */}
      <Stack.Protected guard={state.status === 'signedIn' && hasCurrentConsent(state.user)}>
        <Stack.Screen name="(app)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedIn' && !hasCurrentConsent(state.user)}>
        <Stack.Screen name="consent" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={state.status === 'signedOut'}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

registerServiceWorker();

export default function RootLayout() {
  useOtaUpdates();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      <SpaceBackground />
      <ThemeProvider value={theme}>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </ThemeProvider>
    </View>
  );
}
