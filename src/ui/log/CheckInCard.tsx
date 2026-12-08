import { useState } from 'react';
import { MoxieWidgets } from '../../../modules/moxie-widgets';
import { ApiError } from '../../api/client';
import { tracking } from '../../api/tracking';
import { saveOrQueue } from '../../data/offlineQueue';
import { formatTime } from '../../lib/dates';
import { Button, Card, colors, ErrorText, QueuedText, SavedText } from '../common';
import { ScaleInput } from '../ScaleInput';
import { NOW, resolveWhen, When, WhenPicker } from './WhenPicker';

export function CheckInCard({ onSaved }: { onSaved: () => void }) {
  const [energy, setEnergy] = useState<number | null>(null);
  const [when, setWhen] = useState<When>(NOW);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [queued, setQueued] = useState<string | null>(null);

  async function save() {
    if (energy === null) return setError('Choose an energy score');
    const time = resolveWhen(when);
    if ('error' in time) return setError(time.error);
    setBusy(true);
    setError(null);
    try {
      const result = await saveOrQueue('/check-ins', { energy, recorded_at: time.at }, (body) =>
        tracking.addCheckIn({ ...body, energy }),
      );
      if ('saved' in result) {
        MoxieWidgets.setLatest(energy, Date.parse(result.saved.recorded_at));
        setSaved(`Saved · energy ${energy} at ${formatTime(result.saved.recorded_at)}`);
        setQueued(null);
      } else {
        MoxieWidgets.setLatest(energy, time.at ? Date.parse(time.at) : Date.now());
        setQueued(`Offline · energy ${energy} pushed to the offline queue; it uploads when you’re back online`);
        setSaved(null);
      }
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
      <QueuedText message={queued} />
      <Button title="Save check-in" onPress={save} busy={busy} />
    </Card>
  );
}
