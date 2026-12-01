import { useCallback, useEffect, useState } from 'react';
import { getReadingHistory } from '../services/monitoringService';
import { useAuth } from './useAuth';
import { classify } from '../utils/classifyError';

export const PAGE_SIZE = 20;

const startOfDay = (d) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
const endOfDay = (d) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

export function useMonitoringHistory() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [filters, setFilters] = useState({ from: '', to: '' });
  const [page, setPage] = useState(0);
  const [nonce, setNonce] = useState(0);
  const [section, setSection] = useState({ status: 'loading', data: null, message: '' });

  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to);

  useEffect(() => {
    if (invalidRange) return undefined;
    const controller = new AbortController();
    setSection((p) => ({ ...p, status: 'loading' }));
    getReadingHistory(
      token,
      { start: startOfDay(filters.from), end: endOfDay(filters.to), limit: PAGE_SIZE, offset: page * PAGE_SIZE },
      controller.signal,
    )
      .then((data) => setSection({ status: 'ready', data, message: '' }))
      .catch((err) => {
        if (err.name !== 'AbortError') setSection(classify(err));
      });
    return () => controller.abort();
  }, [token, filters, page, nonce, invalidRange]);

  const updateFilters = useCallback((patch) => {
    setPage(0);
    setFilters((f) => ({ ...f, ...patch }));
  }, []);

  return {
    section,
    filters,
    updateFilters,
    page,
    setPage,
    invalidRange,
    refresh: () => setNonce((n) => n + 1),
  };
}
