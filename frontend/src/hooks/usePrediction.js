import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getModelInfo, getPredictionHistory, predictMonthly } from '../services/predictionService';
import { notifyPredictionSaved } from '../services/predictionEvents';
import { useAuth } from './useAuth';

const loading = { status: 'loading', data: null, message: '' };
const errMessage = (e) => (e instanceof ApiError ? e.message : 'Unable to reach the backend.');

// Maps FastAPI/pydantic 422 details to { field: message }.
const fieldErrors = (err) => {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.detail)) return {};
  return Object.fromEntries(
    err.detail.filter((d) => Array.isArray(d.loc)).map((d) => [d.loc[d.loc.length - 1], d.msg]),
  );
};

export function usePrediction() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [model, setModel] = useState(loading);
  const [history, setHistory] = useState(loading);
  const [result, setResult] = useState(null);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const mounted = useRef(true);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setHistory((h) => (h.data ? h : loading));
    try {
      const res = await getPredictionHistory(token);
      if (mounted.current) setHistory({ status: 'ready', data: res.items ?? [], message: '' });
    } catch (e) {
      if (mounted.current) setHistory({ status: 'error', data: null, message: errMessage(e) });
    }
  }, [token]);

  const loadModel = useCallback(async () => {
    if (!token) return;
    setModel(loading);
    try {
      const res = await getModelInfo(token);
      if (mounted.current) setModel({ status: 'ready', data: res, message: '' });
    } catch (e) {
      if (mounted.current) setModel({ status: 'error', data: null, message: errMessage(e) });
    }
  }, [token]);

  useEffect(() => {
    loadModel();
    loadHistory();
  }, [loadModel, loadHistory]);

  const predict = useCallback(
    async (form) => {
      if (inFlight.current) return; // a double submit must not create a second history record
      inFlight.current = true;
      setPredicting(true);
      setError('');
      setServerFieldErrors({});
      try {
        const res = await predictMonthly(token, {
          year: Number(form.year),
          month: Number(form.month),
          consumption_kwh: Number(form.consumption_kwh),
          existing_credits: Number(form.existing_credits),
          tariff_per_kwh: Number(form.tariff_per_kwh),
        });
        if (!mounted.current) return;
        setResult(res);
        if (res.saved) {
          loadHistory();
          notifyPredictionSaved(); // Dashboard's Latest Prediction refetches from the backend
        }
        if (res.model) setModel({ status: 'ready', data: res.model, message: '' });
      } catch (e) {
        if (!mounted.current) return;
        setServerFieldErrors(fieldErrors(e));
        setError(e instanceof ApiError && e.status === 422 ? 'Please correct the highlighted inputs.' : errMessage(e));
      } finally {
        inFlight.current = false;
        if (mounted.current) setPredicting(false);
      }
    },
    [token, loadHistory],
  );

  return { model, history, result, predicting, error, serverFieldErrors, predict, loadHistory, loadModel };
}
