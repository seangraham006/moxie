import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError } from '../api/client';
import { ActivityLog, ActivityType, CheckIn, Measure, tracking } from '../api/tracking';
import { confirmAction } from '../lib/confirm';
import { parseInputString, toInputString } from '../lib/dates';
import { validateValue } from '../lib/validation';
import { Button, Card, colors, ErrorText, Label, styles } from './common';
import { EnergyEffect, EnergyEffectInput } from './EnergyEffectInput';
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
  onDeleted,
}: {
  entry: Entry;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [time, setTime] = useState(toInputString(entry.item.recorded_at));
  const [energy, setEnergy] = useState<number | null>(entry.kind === 'checkin' ? entry.item.energy : null);
  const [text, setText] = useState(entry.kind === 'log' ? String(entry.item.value) : '');
  const [unit, setUnit] = useState(entry.kind === 'log' ? entry.item.unit : '');
  // Older logs have no answer; it stays unanswered unless one is chosen.
  const [effect, setEffect] = useState<EnergyEffect | null>(
    entry.kind === 'log' ? ((entry.item.energy_effect ?? null) as EnergyEffect | null) : null,
  );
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
        if (energy === null) return setError('Choose an energy score');
        await tracking.updateCheckIn(entry.item.id, { energy, recorded_at });
      } else {
        if (!entry.measure) return setError('Activity unavailable');
        const parsed = validateValue(entry.measure, unit, text);
        if ('error' in parsed) return setError(parsed.error);
        await tracking.updateActivityLog(entry.item.id, {
          value: parsed.value,
          unit,
          recorded_at,
          ...(effect === null ? {} : { energy_effect: effect }),
        });
      }
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const what = entry.kind === 'checkin' ? 'this check-in' : `this ${entry.type?.name ?? 'activity'} entry`;
    if (!(await confirmAction('Delete entry?', `Permanently delete ${what}?`))) return;
    setBusy(true);
    setError(null);
    try {
      if (entry.kind === 'checkin') await tracking.deleteCheckIn(entry.item.id);
      else await tracking.deleteActivityLog(entry.item.id);
      onDeleted();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose}>
      <Card style={{ backgroundColor: colors.cardSolid }} title={entry.kind === 'checkin' ? 'Edit check-in' : `Edit ${entry.type?.name ?? 'activity'}`}>
        {entry.kind === 'checkin' ? (
          <ScaleInput label="Energy" lowLabel="1 · drained" highLabel="5 · energised" value={energy} onChange={setEnergy} color={colors.energy} />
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
        {entry.kind === 'log' && <EnergyEffectInput value={effect} onChange={setEffect} />}
        <Label>When (local time)</Label>
        <TextInput style={styles.input} value={time} onChangeText={setTime} autoCapitalize="none" placeholder="YYYY-MM-DD HH:mm" placeholderTextColor={colors.muted} />
        <ErrorText message={error} />
        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <Button title="Delete" variant="danger" onPress={remove} />
          </View>
          <Pressable onPress={onClose} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text style={{ color: colors.muted, fontSize: 16 }}>Cancel</Text>
          </Pressable>
          <Button title="Save changes" onPress={save} busy={busy} />
        </View>
      </Card>
    </Sheet>
  );
}
