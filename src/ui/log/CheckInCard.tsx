import { useState } from 'react';
import { MoxieWidgets } from '../../../modules/moxie-widgets';
import { ApiError } from '../../api/client';
import { tracking } from '../../api/tracking';
import { formatTime } from '../../lib/dates';
import { Button, Card, colors, ErrorText, SavedText } from '../common';
import { ScaleInput } from '../ScaleInput';
import { NOW, resolveWhen, When, WhenPicker } from './WhenPicker';

export function CheckInCard({ onSaved }: { onSaved: () => void }) {
  const [energy, setEnergy] = useState<number | null>(null);
  const [when, setWhen] = useState<When>(NOW);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function save() {
    if (energy === null) return setError('Choose an energy score');
    const time = resolveWhen(when);
    if ('error' in time) return setError(time.error);
    setBusy(true);
    setError(null);
    try {
      const item = await tracking.addCheckIn({ energy, recorded_at: time.at });
      MoxieWidgets.setLatest(energy, Date.parse(item.recorded_at));
      setSaved(`Saved · energy ${energy} at ${formatTime(item.recorded_at)}`);
      setEnergy(null);
      setWhen(NOW);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="How’s your energy?" accent={colors.energy} delay={60}>
      <ScaleInput label="Energy" lowLabel="1 · drained" highLabel="5 · energised" value={energy} onChange={setEnergy} color={colors.energy} />
      <WhenPicker value={when} onChange={setWhen} />
      <ErrorText message={error} />
      <SavedText message={saved} />
      <Button title="Save check-in" onPress={save} busy={busy} />
    </Card>
  );
}
