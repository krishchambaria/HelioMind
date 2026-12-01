import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import {
  calculateSavings,
  getSavingsHistory,
  getSavingsMonthly,
  getSavingsSummary,
} from '../services/savingsService';
import { useAuth } from './useAuth';

const loading = { status: 'loading', data: null, message: '' };
const errMessage = (e) => (e instanceof ApiError ? e.message : 'Unable to reach the backend.');

const fieldErrors = (err) => {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.detail)) return {};
  return Object.fromEntries(
    err.detail.filter((d) => Array.isArray(d.loc)).map((d) => [d.loc[d.loc.length - 1], d.msg]),
  );
};

export function useSavings() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [filters, setFilters] = useState({ year: '', month: '' });
  const [summary, setSummary] = useState(loading);
  const [history, setHistory] = useState(loading);
  const [monthly, setMonthly] = useState(loading);
  const [calculating, setCalculating] = useState(false);
  const [outcome, setOutcome] = useState(null); // { tone, message, result }
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const seq = useRef({ summary: 0, history: 0, monthly: 0 });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Newer requests win: a slow response for an old filter never overwrites a newer one.
  const load = useCallback(async (name, setter, fetcher) => {
    const id = ++seq.current[name];
    setter((s) => (s.data ? s : loading));
    try {
      const data = await fetcher();
      if (mounted.current && id === seq.current[name]) setter({ status: 'ready', data, message: '' });
    } catch (e) {
      if (mounted.current && id === seq.current[name]) {
        setter((s) => ({ status: 'error', data: s.data, message: errMessage(e) }));
      }
    }
  }, []);

  const refresh = useCallback(() => {
    if (!token) return Promise.resolve();
    return Promise.all([
      load('summary', setSummary, () => getSavingsSummary(token, filters)),
      load('monthly', setMonthly, () => getSavingsMonthly(token, filters)),
      load('history', setHistory, () => getSavingsHistory(token, filters)),
    ]);
  }, [token, filters, load]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setYear = (year) => setFilters({ year, month: '' }); // a month filter only makes sense with a year
  const setMonth = (month) => setFilters((f) => ({ ...f, month }));
  const clearFilters = () => setFilters({ year: '', month: '' });

  const calculate = useCallback(
    async (form) => {
      if (inFlight.current) return; // guards against double submits
      inFlight.current = true;
      setCalculating(true);
      setOutcome(null);
      setServerFieldErrors({});
      try {
        const res = await calculateSavings(token, {
          year: Number(form.year),
          month: Number(form.month),
          consumption_kwh: Number(form.consumption_kwh),
          tariff_per_kwh: Number(form.tariff_per_kwh),
        });
        if (!mounted.current) return;
        setOutcome({ tone: res.duplicate ? 'info' : 'success', message: res.message, result: res });
        await refresh();
      } catch (e) {
        if (!mounted.current) return;
        setServerFieldErrors(fieldErrors(e));
        setOutcome({
          tone: 'error',
          message: e instanceof ApiError && e.status === 422 ? 'Please correct the highlighted inputs.' : errMessage(e),
        });
      } finally {
        inFlight.current = false;
        if (mounted.current) setCalculating(false);
      }
    },
    [token, refresh],
  );

  return {
    filters, setYear, setMonth, clearFilters,
    summary, history, monthly,
    calculating, outcome, serverFieldErrors, calculate, refresh,
  };
}
