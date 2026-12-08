import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { ApiError } from '../../api/client';
import { tracking } from '../../api/tracking';
import { saveOrQueue } from '../../data/offlineQueue';
import { useTracking } from '../../data/TrackingContext';
import { formatAmount, formatNumber, formatTime } from '../../lib/dates';
import { validateValue } from '../../lib/validation';
import { Button, Card, colors, ErrorText, Label, QueuedText, SavedText, styles } from '../common';
import { describeEffect, EnergyEffect, EnergyEffectInput } from '../EnergyEffectInput';
import { ScaleInput } from '../ScaleInput';
import { Select } from '../Select';
import { UnitPicker } from '../UnitPicker';
import { NOW, resolveWhen, When, WhenPicker } from './WhenPicker';

/** Fills the form in from a "Today" chip; `nonce` makes a repeat tap on the same chip apply again. */
export type Prefill = { typeId: string; value: number; unit: string; nonce: number };

export function ActivityCard({ prefill, onSaved }: { prefill: Prefill | null; onSaved: () => void }) {
  const { types, visibleTypes, measureFor, loaded, error: loadError } = useTracking();
  const { activity } = useLocalSearchParams<{ activity?: string }>();
  const [typeId, setTypeId] = useState<string | null>(null);
  const [unit, setUnit] = useState('');
  const [text, setText] = useState('');
  const [effect, setEffect] = useState<EnergyEffect | null>(null);
  const [when, setWhen] = useState<When>(NOW);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [queued, setQueued] = useState<string | null>(null);

  const type = types.find((t) => t.id === typeId) ?? null;
  const measure = type ? measureFor(type) : undefined;

  function select(id: string) {
    const next = types.find((t) => t.id === id);
    setTypeId(id);
    setUnit(next?.default_unit ?? '');
    setText('');
    setSaved(null);
    setQueued(null);
    setError(null);
  }

  // Preselect from a deep link (?activity=<id or name>) or fall back to the first activity.
  useEffect(() => {
    if (!types.length) return;
    const wanted = activity?.toLowerCase();
    const match = wanted && types.find((t) => t.id === wanted || t.name.toLowerCase() === wanted);
    if (match) select(match.id);
    else if (!typeId || !visibleTypes.some((t) => t.id === typeId)) select((visibleTypes[0] ?? types[0]).id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [types, activity]);

  // Hidden activities aren't offered, except one already chosen (from a link or a Today chip).
  const options = types.filter((t) => !t.hidden || t.id === typeId);

  useEffect(() => {
    if (!prefill || !types.some((t) => t.id === prefill.typeId)) return;
    setTypeId(prefill.typeId);
    setUnit(prefill.unit);
    setText(formatNumber(prefill.value));
    setEffect(null);
    setWhen(NOW);
    setSaved(null);
    setQueued(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  async function save() {
    if (!type || !measure) return;
    const parsed = validateValue(measure, unit, text);
    if ('error' in parsed) return setError(parsed.error);
    if (effect === null) return setError('Choose how it changed your energy');
    const time = resolveWhen(when);
    if ('error' in time) return setError(time.error);
    setBusy(true);
    setError(null);
    try {
      const entry = {
        activity_type_id: type.id,
        value: parsed.value,
        unit,
        energy_effect: effect,
        recorded_at: time.at,
      };
      const result = await saveOrQueue('/activity-logs', entry, (body) => tracking.addActivityLog({ ...entry, ...body }));
      const what = `${type.name} ${formatAmount(parsed.value, unit)} · ${describeEffect(effect)}`;
      if ('saved' in result) {
        setSaved(`Saved · ${what} at ${formatTime(result.saved.recorded_at)}`);
        setQueued(null);
      } else {
        setQueued(`Offline · ${what} pushed to the offline queue; it uploads when you’re back online`);
        setSaved(null);
      }
      setText('');
      setEffect(null);
      setWhen(NOW);
      onSaved();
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
          <Select value={typeId} onChange={select} options={options.map((t) => ({ value: t.id, label: t.name }))} />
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
          <WhenPicker value={when} onChange={setWhen} />
          <ErrorText message={error} />
          <SavedText message={saved} />
          <QueuedText message={queued} />
          <Button title="Save activity" onPress={save} busy={busy} disabled={!type} />
        </>
      )}
    </Card>
  );
}
