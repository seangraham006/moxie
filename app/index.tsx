import { useState } from 'react';
import { Button, Platform, StyleSheet, Text, View } from 'react-native';
import { resetDemoWidget } from '../widgets/resetDemoWidget';

export default function TodayScreen() {
  const [reset, setReset] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Moxie</Text>
      <Text style={styles.body}>
        This is an early widget feasibility prototype. No personal data is stored.
      </Text>
      {Platform.OS === 'android' && (
        <>
          <Button
            title="Reset widget demo"
            onPress={() => {
              resetDemoWidget();
              setReset(true);
            }}
          />
          {reset && <Text style={styles.body}>Widget snapshot reset.</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 16, alignItems: 'flex-start' },
  heading: { fontSize: 28, fontWeight: 'bold' },
  body: { fontSize: 16 },
});
