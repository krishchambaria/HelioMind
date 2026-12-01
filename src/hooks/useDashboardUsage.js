import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getUsage, getUsageHistory } from '../services/dashboardService';
import { onPredictionSaved } from '../services/predictionEvents';
import { useAuth } from './useAuth';

const loadingSection = { status: 'loading', data: null, message: '' };

// status: loading | ready | error | auth
function failure(err, previous) {
  const data = previous?.data ?? null;
  if (err instanceof ApiError && err.status === 401) {
    return { status: 'auth', data, message: 'Your session has expired. Sign in again to load your dashboard.' };
  }
  const extra = err instanceof ApiError && typeof err.detail === 'string' && err.detail ? ` (${err.detail})` : '';
  const message = err instanceof ApiError ? `${err.message}${extra}` : 'Unable to reach the backend.';
  return { status: 'error', data, message, code: err instanceof ApiError ? err.code : 'network' };
}

export function useDashboardUsage() {
  const { session } = useAuth();
  const token = session?.access_token;
  const userId = session?.user?.id;
  const [usage, setUsage] = useState(loadingSection);
  const [history, setHistory] = useState(loadingSection);
  const usageCtl = useRef(null);
  const historyCtl = useRef(null);
  const ownerRef = useRef(userId);

  const loadUsage = useCallback(() => {
    usageCtl.current?.abort();
    if (!token) {
      setUsage({ status: 'auth', data: null, message: 'You are not signed in.' });
      return;
    }
    const controller = new AbortController();
    usageCtl.current = controller;
    setUsage((p) => ({ ...p, status: 'loading', message: '' }));
    getUsage(token, controller.signal)
      .then((data) => setUsage({ status: 'ready', data, message: '' }))
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setUsage((p) => failure(err, p));
      });
  }, [token]);

  const loadHistory = useCallback(() => {
    historyCtl.current?.abort();
    if (!token) {
      setHistory({ status: 'auth', data: null, message: 'You are not signed in.' });
      return;
    }
    const controller = new AbortController();
    historyCtl.current = controller;
    setHistory((p) => ({ ...p, status: 'loading', message: '' }));
    getUsageHistory(token, controller.signal)
      .then((data) => setHistory({ status: 'ready', data, message: '' }))
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setHistory((p) => failure(err, p));
      });
  }, [token]);

  useEffect(() => {
    // A different account must never see the previous account's figures.
    if (ownerRef.current !== userId) {
      ownerRef.current = userId;
      setUsage(loadingSection);
      setHistory(loadingSection);
    }
    loadUsage();
    loadHistory();
    return () => {
      usageCtl.current?.abort();
      historyCtl.current?.abort();
    };
  }, [loadUsage, loadHistory, userId]);

  const refresh = useCallback(() => {
    loadUsage();
    loadHistory();
  }, [loadUsage, loadHistory]);

  // A prediction was just saved: the monthly graphs and totals must include it straight away.
  useEffect(() => onPredictionSaved(refresh), [refresh]);

  const loading = usage.status === 'loading' || history.status === 'loading';
  return { usage, history, refresh, loading };
}
