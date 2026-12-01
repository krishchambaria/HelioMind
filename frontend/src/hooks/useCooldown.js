import { useCallback, useEffect, useState } from 'react';

/** Countdown in whole seconds; start(n) begins a new cooldown. */
export function useCooldown() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const start = useCallback((n = 60) => setSeconds(n), []);
  return { seconds, start };
}
