import { ScrollView, Text, View } from 'react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { Button, Card, colors, styles } from '../../src/ui/common';

export default function SettingsScreen() {
  const { state, signOut } = useAuth();
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <Card title="Account">
          <Text style={{ fontSize: 16, color: colors.text }}>
            {state.status === 'signedIn' ? state.user.email : ''}
          </Text>
          <Button title="Sign out" variant="secondary" onPress={signOut} />
        </Card>
      </View>
    </ScrollView>
  );
}
