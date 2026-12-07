import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../src/api/client';
import { MoxieWidgets } from '../../modules/moxie-widgets';
import { tracking } from '../../src/api/tracking';
import { useTracking } from '../../src/data/TrackingContext';
import { validateValue } from '../../src/lib/validation';
import { Button, Card, colors, ErrorText, Label, SavedText, styles } from '../../src/ui/common';
import { describeEffect, EnergyEffect, EnergyEffectInput } from '../../src/ui/EnergyEffectInput';
import { ScaleInput } from '../../src/ui/ScaleInput';
import { Select } from '../../src/ui/Select';
import { UnitPicker } from '../../src/ui/UnitPicker';

const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function CheckInCard() {
  const [energy, setEnergy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function save() {
    if (energy === null) return setError('Choose an energy score');
    setBusy(true);
    setError(null);
    try {
      await tracking.addCheckIn({ energy });
      MoxieWidgets.setLatest(energy, Date.now());
      setSaved(`Saved at ${clock()} · energy ${energy}`);
      setEnergy(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="How’s your energy?" accent={colors.energy}>
      <ScaleInput label="Energy" lowLabel="1 · drained" highLabel="5 · energised" value={energy} onChange={setEnergy} color={colors.energy} />
      <ErrorText message={error} />
      <SavedText message={saved} />
      <Button title="Save check-in" onPress={save} busy={busy} />
    </Card>
  );
}

function ActivityCard() {
  const { types, measureFor, loaded, error: loadError } = useTracking();
  const { activity } = useLocalSearchParams<{ activity?: string }>();
  const [typeId, setTypeId] = useState<string | null>(null);
  const [unit, setUnit] = useState('');
  const [text, setText] = useState('');
  const [effect, setEffect] = useState<EnergyEffect | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const type = types.find((t) => t.id === typeId) ?? null;
  const measure = type ? measureFor(type) : undefined;

  // Preselect from a deep link (?activity=<id or name>) or fall back to the first activity.
  useEffect(() => {
    if (!types.length) return;
    const wanted = activity?.toLowerCase();
    const match = wanted && types.find((t) => t.id === wanted || t.name.toLowerCase() === wanted);
    if (match) select(match.id);
    else if (!typeId) select(types[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [types, activity]);

  function select(id: string) {
    const next = types.find((t) => t.id === id);
    setTypeId(id);
    setUnit(next?.default_unit ?? '');
    setText('');
    setSaved(null);
    setError(null);
  }

  async function save() {
    if (!type || !measure) return;
    const parsed = validateValue(measure, unit, text);
    if ('error' in parsed) return setError(parsed.error);
    if (effect === null) return setError('Choose how it changed your energy');
    setBusy(true);
    setError(null);
    try {
      await tracking.addActivityLog({ activity_type_id: type.id, value: parsed.value, unit, energy_effect: effect });
      setSaved(`Saved at ${clock()} · ${type.name} ${parsed.value}${unit === 'scale' ? '' : ' ' + unit} · ${describeEffect(effect)}`);
      setText('');
      setEffect(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Log an activity" delay={120} accent={colors.series[2]}>
      {!loaded ? (
        <Text style={{ color: colors.muted }}>Loading…</Text>
      ) : loadError ? (
        <ErrorText message={loadError} />
      ) : (
        <>
          <Label>Activity</Label>
          <Select
            value={typeId}
            onChange={select}
            options={types.map((t) => ({ value: t.id, label: t.name }))}
          />
          {measure?.key === 'intensity' ? (
            <ScaleInput
              label="Workout intensity"
              lowLabel="1 · easy"
              highLabel="5 · maximal"
              value={text ? Number(text) : null}
              onChange={(n) => setText(String(n))}
            />
          ) : measure ? (
            <>
              <Label>{measure.label}</Label>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextInput
                  style={[styles.input, { flexGrow: 1, minWidth: 120 }]}
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  value={text}
                  onChangeText={setText}
                  onSubmitEditing={save}
                />
                <UnitPicker units={measure.units} value={unit} onChange={setUnit} />
              </View>
            </>
          ) : null}
          <EnergyEffectInput value={effect} onChange={setEffect} />
          <ErrorText message={error} />
          <SavedText message={saved} />
          <Button title="Save activity" onPress={save} busy={busy} disabled={!type} />
        </>
      )}
    </Card>
  );
}

export default function LogScreen() {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <CheckInCard />
        <ActivityCard />
      </View>
    </ScrollView>
  );
}
