import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError } from '../api/client';
import { ActivityLog, ActivityType, CheckIn, Measure, tracking } from '../api/tracking';
import { parseInputString, toInputString } from '../lib/dates';
import { validateValue } from '../lib/validation';
import { Button, Card, colors, ErrorText, Label, styles } from './common';
import { ScaleInput } from './ScaleInput';
import { UnitPicker } from './UnitPicker';

export type Entry =
  | { kind: 'checkin'; item: CheckIn }
  | { kind: 'log'; item: ActivityLog; type?: ActivityType; measure?: Measure };

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(4, 6, 24, 0.7)', justifyContent: 'center', padding: 16 }}>
        <ScrollView contentContainerStyle={{ alignItems: 'center', flexGrow: 1, justifyContent: 'center' }}>
          <View style={{ width: '100%', maxWidth: 460 }}>{children}</View>
        </ScrollView>
      </View>
    </Modal>
  );
}

export function EditEntryModal({
  entry,
  onClose,
  onSaved,
}: {
  entry: Entry;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [time, setTime] = useState(toInputString(entry.item.recorded_at));
  const [mood, setMood] = useState<number | null>(entry.kind === 'checkin' ? entry.item.mood : null);
  const [fatigue, setFatigue] = useState<number | null>(entry.kind === 'checkin' ? entry.item.mental_fatigue : null);
  const [text, setText] = useState(entry.kind === 'log' ? String(entry.item.value) : '');
  const [unit, setUnit] = useState(entry.kind === 'log' ? entry.item.unit : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const when = parseInputString(time);
    if (!when) return setError('Time must look like 2026-12-31 18:30');
    if (when.getTime() > Date.now() + 5 * 60_000) return setError('Time cannot be in the future');
    setBusy(true);
    setError(null);
    try {
      const recorded_at = when.toISOString();
      if (entry.kind === 'checkin') {
        if (mood === null || fatigue === null) return setError('Choose both scores');
        await tracking.updateCheckIn(entry.item.id, { mood, mental_fatigue: fatigue, recorded_at });
      } else {
        if (!entry.measure) return setError('Activity unavailable');
        const parsed = validateValue(entry.measure, unit, text);
        if ('error' in parsed) return setError(parsed.error);
        await tracking.updateActivityLog(entry.item.id, { value: parsed.value, unit, recorded_at });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose}>
      <Card style={{ backgroundColor: colors.cardSolid }} title={entry.kind === 'checkin' ? 'Edit check-in' : `Edit ${entry.type?.name ?? 'activity'}`}>
        {entry.kind === 'checkin' ? (
          <>
            <ScaleInput label="Mood" lowLabel="1 · low" highLabel="5 · great" value={mood} onChange={setMood} color={colors.mood} />
            <ScaleInput label="Mental fatigue" lowLabel="1 · fresh" highLabel="5 · exhausted" value={fatigue} onChange={setFatigue} color={colors.fatigue} />
          </>
        ) : entry.measure?.key === 'intensity' ? (
          <ScaleInput label="Workout intensity" lowLabel="1 · easy" highLabel="5 · maximal" value={text ? Number(text) : null} onChange={(n) => setText(String(n))} />
        ) : entry.measure ? (
          <>
            <Label>{entry.measure.label}</Label>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <TextInput style={[styles.input, { flexGrow: 1, minWidth: 120 }]} placeholderTextColor={colors.muted} keyboardType="decimal-pad" value={text} onChangeText={setText} />
              <UnitPicker units={entry.measure.units} value={unit} onChange={setUnit} />
            </View>
          </>
        ) : null}
        <Label>When (local time)</Label>
        <TextInput style={styles.input} value={time} onChangeText={setTime} autoCapitalize="none" placeholder="YYYY-MM-DD HH:mm" placeholderTextColor={colors.muted} />
        <ErrorText message={error} />
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
          <Pressable onPress={onClose} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text style={{ color: colors.muted, fontSize: 16 }}>Cancel</Text>
          </Pressable>
          <Button title="Save changes" onPress={save} busy={busy} />
        </View>
      </Card>
    </Sheet>
  );
}
