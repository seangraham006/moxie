import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTracking } from '../../src/data/TrackingContext';
import { styles } from '../../src/ui/common';
import { ActivityCard, Prefill } from '../../src/ui/log/ActivityCard';
import { CheckInCard } from '../../src/ui/log/CheckInCard';
import { TodayStrip } from '../../src/ui/log/TodayStrip';

export default function LogScreen() {
  const { entriesChanged } = useTracking();
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <TodayStrip onRepeat={setPrefill} />
        <CheckInCard onSaved={entriesChanged} />
        <ActivityCard prefill={prefill} onSaved={entriesChanged} />
      </View>
    </ScrollView>
  );
}
