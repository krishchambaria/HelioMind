import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import {
  getCreditMonthlyHistory,
  getCreditSummary,
  getCreditTransactions,
  processCredits,
} from '../services/creditsService';
import { useAuth } from './useAuth';

const loading = { status: 'loading', data: null, message: '' };
const errMessage = (e) => (e instanceof ApiError ? e.message : 'Unable to reach the backend.');

const fieldErrors = (err) => {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.detail)) return {};
  return Object.fromEntries(
    err.detail.filter((d) => Array.isArray(d.loc)).map((d) => [d.loc[d.loc.length - 1], d.msg]),
  );
};

export function useEnergyCredits() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [summary, setSummary] = useState(loading);
  const [transactions, setTransactions] = useState(loading);
  const [monthly, setMonthly] = useState(loading);
  const [processing, setProcessing] = useState(false);
  const [outcome, setOutcome] = useState(null); // { tone, message }
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const mounted = useRef(true);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async (setter, fetcher) => {
    setter((s) => (s.data ? s : loading));
    try {
      const data = await fetcher();
      if (mounted.current) setter({ status: 'ready', data, message: '' });
    } catch (e) {
      if (mounted.current) setter((s) => ({ status: 'error', data: s.data, message: errMessage(e) }));
    }
  }, []);

  const refresh = useCallback(() => {
    if (!token) return Promise.resolve();
    return Promise.all([
      load(setSummary, () => getCreditSummary(token)),
      load(setTransactions, async () => (await getCreditTransactions(token, 15)).items ?? []),
      load(setMonthly, () => getCreditMonthlyHistory(token, 12)),
    ]);
  }, [token, load]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const process = useCallback(
    async (form) => {
      if (inFlight.current) return; // guards against double submits
      inFlight.current = true;
      setProcessing(true);
      setOutcome(null);
      setServerFieldErrors({});
      try {
        const res = await processCredits(token, {
          year: Number(form.year),
          month: Number(form.month),
          consumption_kwh: Number(form.consumption_kwh),
          tariff_per_kwh: Number(form.tariff_per_kwh),
        });
        if (!mounted.current) return;
        setOutcome({ tone: res.duplicate || !res.recorded ? 'info' : 'success', message: res.message, result: res });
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
        if (mounted.current) setProcessing(false);
      }
    },
    [token, refresh],
  );

  return { summary, transactions, monthly, processing, outcome, serverFieldErrors, process, refresh };
}
