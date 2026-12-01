import { useEffect, useState } from 'react';
import { getHealth } from '../services/healthService';

export function useApiHealth() {
  const [state, setState] = useState({ status: 'loading', data: null });

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then((data) => setState({ status: 'ok', data }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState({ status: 'error', data: null });
      });
    return () => controller.abort();
  }, []);

  return state;
}
