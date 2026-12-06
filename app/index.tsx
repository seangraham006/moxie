import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { resetDemoWidget } from '../widgets/resetDemoWidget';
import { useAuth } from '../src/auth/AuthContext';

export default function TodayScreen() {
  const [reset, setReset] = useState(false);
  const { state, signOut } = useAuth();

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.column}>
        <Text style={styles.heading}>Moxie</Text>
        <Text style={styles.subheading}>
          {state.status === 'signedIn' ? `Signed in as ${state.user.email}` : ''}
        </Text>
        <Pressable accessibilityRole="button" onPress={signOut} style={styles.secondary}>
          <Text style={styles.secondaryText}>Sign out</Text>
        </Pressable>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Early prototype</Text>
          <Text style={styles.body}>
            This build only checks that Android home-screen widgets work. No personal data is
            stored, and check-ins are not implemented yet.
          </Text>
        </View>

        {Platform.OS === 'android' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Widget demo</Text>
            <Text style={styles.body}>
              Add the “Moxie widget demo” widget to your home screen, tap it, then reset it here.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              onPress={() => {
                resetDemoWidget();
                setReset(true);
              }}
            >
              <Text style={styles.buttonText}>Reset widget demo</Text>
            </Pressable>
            {reset && <Text style={styles.status}>Widget snapshot reset.</Text>}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 20, alignItems: 'center' },
  column: { width: '100%', maxWidth: 640, gap: 16 },
  heading: { fontSize: 32, fontWeight: '800', color: '#0f172a' },
  subheading: { fontSize: 16, color: '#475569', marginTop: -10 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  body: { fontSize: 16, lineHeight: 23, color: '#334155' },
  button: {
    backgroundColor: '#0f766e',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignSelf: 'flex-start',
  },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  status: { fontSize: 14, color: '#0f766e' },
  secondary: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#0f766e',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  secondaryText: { color: '#0f766e', fontWeight: '600' },
});
