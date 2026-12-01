import { useCallback, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { setTrackerMode, setTrackerPosition } from '../services/trackerService';
import { useAuth } from './useAuth';

export function useTrackerCommands(onDone) {
  const { session } = useAuth();
  const token = session?.access_token;
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null); // { tone: 'success' | 'error', message }

  const run = useCallback(
    async (call) => {
      setPending(true);
      setResult(null);
      try {
        const res = await call();
        setResult({ tone: 'success', message: res.message });
        onDone?.();
      } catch (err) {
        setResult({
          tone: 'error',
          message: err instanceof ApiError ? err.message : 'Unable to reach the backend.',
        });
      } finally {
        setPending(false);
      }
    },
    [onDone],
  );

  return {
    pending,
    result,
    changeMode: (mode) => run(() => setTrackerMode(token, mode)),
    applyPosition: (az, el) => run(() => setTrackerPosition(token, az, el)),
  };
}
