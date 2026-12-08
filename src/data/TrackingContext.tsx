import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityType, Measure, tracking } from '../api/tracking';
import { useAuth } from '../auth/AuthContext';
import { loadTrackingCache, saveTrackingCache } from './trackingCache';

type TrackingContextValue = {
  /** Every activity, hidden ones included (History still shows their entries). */
  types: ActivityType[];
  /** The activities to offer when logging and charting: those the user hasn't hidden. */
  visibleTypes: ActivityType[];
  measures: Measure[];
  loaded: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /** Bumped when entries may have changed outside this screen (e.g. saved from a widget). */
  entriesVersion: number;
  entriesChanged: () => void;
  measureFor: (type: ActivityType) => Measure | undefined;
};

const TrackingContext = createContext<TrackingContextValue | null>(null);

export function TrackingProvider({ children }: { children: React.ReactNode }) {
  const [types, setTypes] = useState<ActivityType[]>([]);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entriesVersion, setEntriesVersion] = useState(0);
  const entriesChanged = useCallback(() => setEntriesVersion((v) => v + 1), []);

  const { state } = useAuth();
  const userId = state.status === 'signedIn' ? state.user.id : null;
  const haveData = useRef(false);

  const reload = useCallback(async () => {
    try {
      const [t, m] = await Promise.all([tracking.activityTypes(), tracking.measures()]);
      setTypes(t);
      setMeasures(m);
      setError(null);
      haveData.current = true;
      if (userId) await saveTrackingCache({ userId, types: t, measures: m }).catch(() => {});
    } catch (e) {
      // Keep showing the saved list when offline; only an empty screen needs the error.
      if (!haveData.current) setError(e instanceof Error ? e.message : 'Could not load activities');
    } finally {
      setLoaded(true);
    }
  }, [userId]);

  useEffect(() => {
    (async () => {
      // Show the list saved last time straight away (and offline), then fetch the current one.
      const cached = userId ? await loadTrackingCache(userId) : null;
      if (cached && !haveData.current) {
        setTypes(cached.types);
        setMeasures(cached.measures);
        haveData.current = true;
        setLoaded(true);
      }
      await reload();
    })();
  }, [reload, userId]);

  const value = useMemo(
    () => ({
      types,
      visibleTypes: types.filter((t) => !t.hidden),
      measures,
      loaded,
      error,
      reload,
      entriesVersion,
      entriesChanged,
      measureFor: (type: ActivityType) => measures.find((m) => m.key === type.measure),
    }),
    [types, measures, loaded, error, reload, entriesVersion, entriesChanged],
  );
  return <TrackingContext.Provider value={value}>{children}</TrackingContext.Provider>;
}

export function useTracking(): TrackingContextValue {
  const context = useContext(TrackingContext);
  if (!context) throw new Error('useTracking must be used inside TrackingProvider');
  return context;
}
