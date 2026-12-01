import { useCallback, useEffect, useRef, useState } from 'react';
import { sortNewestFirst } from '../dashboard/records';
import { ApiError } from '../services/apiClient';
import { onPredictionSaved } from '../services/predictionEvents';
import { getPredictionHistory } from '../services/predictionService';
import { useAuth } from './useAuth';

const PAGE = 50;
const MAX_PAGES = 40; // safety stop: 2,000 records

/*
 * All of the signed-in user's saved predictions (GET /predictions/history, own records only), newest first.
 * The summary cards, graphs and Historical Records table all read this one list.
 * status: loading | ready | error | auth. After a failed refresh the last loaded records stay on screen.
 */
const initial = { status: 'loading', records: [], loaded: false, message: '' };

async function fetchAll(token, signal) {
  const byId = new Map();
  let total = Infinity;
  for (let i = 0; i < MAX_PAGES && byId.size < total; i += 1) {
    const res = await getPredictionHistory(token, PAGE, signal, byId.size);
    const batch = Array.isArray(res?.items) ? res.items : [];
    if (Number.isFinite(res?.total)) total = res.total;
    if (batch.length === 0) break;
    batch.forEach((r, n) => byId.set(r.id ?? `${i}-${n}`, r));
    if (!Number.isFinite(res?.total) && batch.length < PAGE) break;
  }
  return [...byId.values()];
}

function failure(err, previous) {
  const keep = { records: previous.records, loaded: previous.loaded };
  if (err instanceof ApiError && err.status === 401) {
    return { ...keep, status: 'auth', message: 'Your session has expired. Sign in again to load your dashboard.' };
  }
  const extra = err instanceof ApiError && typeof err.detail === 'string' && err.detail ? ` (${err.detail})` : '';
  const message = err instanceof ApiError ? `${err.message}${extra}` : 'Unable to reach the backend.';
  return { ...keep, status: 'error', message };
}

export function useDashboardRecords() {
  const { session } = useAuth();
  const token = session?.access_token;
  const userId = session?.user?.id;
  const [state, setState] = useState(initial);
  const controllerRef = useRef(null);
  const ownerRef = useRef(userId);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    if (!token) {
      setState((s) => ({ ...s, status: 'auth', message: 'You are not signed in.' }));
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((s) => ({ ...s, status: 'loading', message: '' }));
    fetchAll(token, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        setState({ status: 'ready', records: sortNewestFirst(items), loaded: true, message: '' });
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setState((s) => failure(err, s));
      });
  }, [token]);

  useEffect(() => {
    // A different account must never see the previous account's records.
    if (ownerRef.current !== userId) {
      ownerRef.current = userId;
      setState(initial);
    }
    load();
    return () => controllerRef.current?.abort();
  }, [load, userId]);

  // A prediction was just saved in this tab: reload so the new record shows up straight away.
  useEffect(() => onPredictionSaved(load), [load]);

  // A prediction saved in another tab appears as soon as this tab is shown again.
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  return { ...state, refresh: load };
}
