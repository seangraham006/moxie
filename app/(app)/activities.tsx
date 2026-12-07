import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { ApiError } from '../../src/api/client';
import { ActivityType, tracking } from '../../src/api/tracking';
import { useTracking } from '../../src/data/TrackingContext';
import { confirmAction } from '../../src/lib/confirm';
import { MEASURE_EXAMPLES } from '../../src/lib/validation';
import { Button, Card, colors, ErrorText, Label, styles } from '../../src/ui/common';
import { Select } from '../../src/ui/Select';
import { UnitPicker } from '../../src/ui/UnitPicker';

function AddActivityCard() {
  const { measures, reload } = useTracking();
  const [name, setName] = useState('');
  const [measureKey, setMeasureKey] = useState<string | null>(null);
  const [unit, setUnit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const measure = measures.find((m) => m.key === measureKey);

  async function add() {
    if (!name.trim()) return setError('Give the activity a name');
    if (!measure) return setError('Choose what to measure');
    setBusy(true);
    setError(null);
    try {
      await tracking.addActivityType({ name, measure: measure.key, default_unit: unit || undefined });
      setName('');
      setMeasureKey(null);
      setUnit('');
      await reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not add activity');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Add your own activity" delay={120} accent={colors.series[1]}>
      <Label>Name</Label>
      <TextInput style={styles.input} placeholder="e.g. Cycling" placeholderTextColor={colors.muted} value={name} onChangeText={setName} maxLength={60} />
      <Label>What do you want to measure?</Label>
      <Select
        value={measureKey}
        placeholder="Choose a measurement"
        onChange={(key) => {
          setMeasureKey(key);
          setUnit(measures.find((m) => m.key === key)?.canonical_unit ?? '');
        }}
        options={measures.map((m) => ({
          value: m.key,
          label: m.label,
          hint: `${m.units.filter((u) => u !== 'scale').join(', ') || '1–5 scale'} · ${MEASURE_EXAMPLES[m.key] ?? ''}`,
        }))}
      />
      {measure && measure.units.length > 1 && (
        <>
          <Label>Default unit</Label>
          <UnitPicker units={measure.units} value={unit} onChange={setUnit} />
        </>
      )}
      <ErrorText message={error} />
      <Button title="Add activity" onPress={add} busy={busy} />
    </Card>
  );
}

function ActivityRow({ type }: { type: ActivityType }) {
  const { measureFor, reload } = useTracking();
  const measure = measureFor(type);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(type.name);
  const [error, setError] = useState<string | null>(null);

  async function rename() {
    setError(null);
    try {
      await tracking.updateActivityType(type.id, { name });
      setEditing(false);
      await reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not rename');
    }
  }

  async function toggleHidden() {
    setError(null);
    try {
      await tracking.setActivityHidden(type.id, !type.hidden);
      await reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not change');
    }
  }

  async function remove() {
    const ok = await confirmAction(
      `Delete ${type.name}?`,
      'This also permanently deletes every entry logged for it.',
    );
    if (!ok) return;
    try {
      await tracking.deleteActivityType(type.id);
      await reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete');
    }
  }

  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flexShrink: 1, opacity: type.hidden ? 0.55 : 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{type.name}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>
            {measure?.label ?? type.measure}
            {type.default_unit !== 'scale' ? ` · ${type.default_unit}` : ''}
            {type.builtin ? ' · built in' : ''}
            {type.hidden ? ' · hidden' : ''}
          </Text>
        </View>
        {!editing && (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button
              title={type.hidden ? 'Show' : 'Hide'}
              variant="secondary"
              onPress={toggleHidden}
            />
            {!type.builtin && (
              <>
                <Button title="Rename" variant="secondary" onPress={() => setEditing(true)} />
                <Button title="Delete" variant="danger" onPress={remove} />
              </>
            )}
          </View>
        )}
      </View>
      {editing && (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextInput style={[styles.input, { flexGrow: 1, minWidth: 140 }]} value={name} onChangeText={setName} maxLength={60} />
          <Button title="Save" onPress={rename} />
          <Button title="Cancel" variant="secondary" onPress={() => { setEditing(false); setName(type.name); setError(null); }} />
        </View>
      )}
      <ErrorText message={error} />
    </View>
  );
}

export default function ActivitiesScreen() {
  const { types, loaded, error } = useTracking();
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={styles.column}>
        <Card title="Your activities" accent={colors.series[4]}>
          <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
            Hide the ones you don’t do: they leave the Log picker and the compare chart, and
            their past entries stay in History. (The home-screen widget always shows the four
            built-in activities.)
          </Text>
          <ErrorText message={error} />
          {!loaded ? <Text style={{ color: colors.muted }}>Loading…</Text> : types.map((t) => <ActivityRow key={t.id} type={t} />)}
        </Card>
        <AddActivityCard />
      </View>
    </ScrollView>
  );
}
