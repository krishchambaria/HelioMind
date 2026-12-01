import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './useAuth';
import { classify } from '../utils/classifyError';

// fetchers: stable object of { key: (token, signal) => Promise }. Polls while the tab is visible.
export function usePolledSections(fetchers, pollMs) {
  const { session } = useAuth();
  const token = session?.access_token;
  const [sections, setSections] = useState(() =>
    Object.fromEntries(Object.keys(fetchers).map((k) => [k, { status: 'loading', data: null, message: '' }])),
  );
  const controllerRef = useRef(null);

  const load = useCallback(
    (silent = false) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      if (!silent) {
        setSections((prev) =>
          Object.fromEntries(Object.keys(fetchers).map((k) => [k, { ...prev[k], status: 'loading' }])),
        );
      }
      Object.entries(fetchers).forEach(([key, fetcher]) => {
        fetcher(token, controller.signal)
          .then((data) => setSections((p) => ({ ...p, [key]: { status: 'ready', data, message: '' } })))
          .catch((err) => {
            if (err.name === 'AbortError') return;
            setSections((p) => ({ ...p, [key]: classify(err) }));
          });
      });
    },
    [token, fetchers],
  );

  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (!document.hidden) load(true);
    }, pollMs);
    return () => {
      clearInterval(id);
      controllerRef.current?.abort();
    };
  }, [load, pollMs]);

  const loading = Object.values(sections).some((s) => s.status === 'loading');
  return { sections, loading, refresh: () => load(false) };
}
