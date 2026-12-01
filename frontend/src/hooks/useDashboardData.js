import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import {
  getCreditSummary,
  getDashboardSummary,
  getEnergyBalance,
  getMonthlyEnergy,
  getRecentActivity,
  getSavingsSummary,
} from '../services/dashboardService';
import { useAuth } from './useAuth';

const FETCHERS = {
  summary: getDashboardSummary,
  monthly: getMonthlyEnergy,
  balance: getEnergyBalance,
  credits: getCreditSummary,
  savings: getSavingsSummary,
  activity: getRecentActivity,
};

const idle = () => ({ status: 'loading', data: null, message: '' });
const initial = Object.fromEntries(Object.keys(FETCHERS).map((k) => [k, idle()]));

export function classify(err) {
  if (err instanceof ApiError && [404, 405, 501].includes(err.status)) {
    return { status: 'unavailable', data: null, message: 'This data is not available from the backend yet.' };
  }
  const message = err instanceof ApiError ? err.message : 'Unable to reach the backend.';
  return { status: 'error', data: null, message };
}

export function useDashboardData() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [sections, setSections] = useState(initial);
  const controllerRef = useRef(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setSections((prev) =>
      Object.fromEntries(Object.keys(FETCHERS).map((k) => [k, { ...prev[k], status: 'loading' }])),
    );

    Object.entries(FETCHERS).forEach(([key, fetcher]) => {
      fetcher(token, controller.signal)
        .then((data) => setSections((p) => ({ ...p, [key]: { status: 'ready', data, message: '' } })))
        .catch((err) => {
          if (err.name === 'AbortError') return;
          setSections((p) => ({ ...p, [key]: classify(err) }));
        });
    });
  }, [token]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  const values = Object.values(sections);
  const loading = values.some((s) => s.status === 'loading');
  const anyReady = values.some((s) => s.status === 'ready');

  return { sections, loading, anyReady, refresh: load };
}
