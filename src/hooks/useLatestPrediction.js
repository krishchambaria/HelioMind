import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { onPredictionSaved } from '../services/predictionEvents';
import { getLatestPrediction } from '../services/predictionService';
import { useAuth } from './useAuth';

/*
 * status:
 *   loading - first request in flight, nothing true to show yet
 *   ready   - request succeeded; `item` is the latest saved prediction, or null = the user has none (normal empty state)
 *   auth    - not signed in / session rejected (HTTP 401)
 *   error   - backend or database failure (message comes from the backend's specific error)
 *   invalid - the backend answered 200 but the body is not a valid latest-prediction response
 * `retrying` is true while a request is in flight after a failure. After a failed refresh the last successfully
 * loaded `item` is kept, so older data is never replaced by an empty state because of an error.
 */
const initial = { status: 'loading', item: null, message: '', code: '', retrying: false };

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// A valid body is { item: null } or { item: { id, created_at, year, month, generation_kwh, ... } }.
export function isValidLatestResponse(res) {
  if (!res || typeof res !== 'object' || !('item' in res)) return false;
  const it = res.item;
  if (it === null) return true;
  return (
    typeof it === 'object' &&
    isNum(it.year) &&
    isNum(it.month) &&
    it.month >= 1 &&
    it.month <= 12 &&
    isNum(it.generation_kwh) &&
    !Number.isNaN(new Date(it.created_at).getTime())
  );
}

function failure(err, previous) {
  const keep = { item: previous.item, retrying: false };
  if (err instanceof ApiError && err.status === 401) {
    return { ...keep, status: 'auth', code: err.code || 'unauthorized', message: 'Your session has expired. Sign in again to load your latest prediction.' };
  }
  if (err instanceof ApiError) {
    // `detail` is the backend's redacted technical cause; it is only sent outside production.
    const extra = typeof err.detail === 'string' && err.detail ? ` (${err.detail})` : '';
    return { ...keep, status: 'error', code: err.code || `http_${err.status}`, message: `${err.message || 'The latest prediction could not be loaded.'}${extra}` };
  }
  return { ...keep, status: 'error', code: 'network', message: 'Unable to reach the backend.' };
}

export function useLatestPrediction() {
  const { session } = useAuth();
  const token = session?.access_token;
  const userId = session?.user?.id;
  const [state, setState] = useState(initial);
  const controllerRef = useRef(null);
  const ownerRef = useRef(userId);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    if (!token) {
      setState((s) => ({ ...s, status: 'auth', code: 'no_session', message: 'You are not signed in.', retrying: false }));
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    // Failed states keep showing the error (with `retrying`) until the retry really answers.
    setState((s) => (s.status === 'ready' ? s : s.status === 'loading' ? s : { ...s, retrying: true }));
    getLatestPrediction(token, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (!isValidLatestResponse(res)) {
          setState((s) => ({
            status: 'invalid', item: s.item, code: 'invalid_response', retrying: false,
            message: 'The server returned a prediction in an unexpected format.',
          }));
          return;
        }
        setState({ status: 'ready', item: res.item, message: '', code: '', retrying: false });
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setState((s) => failure(err, s));
      });
  }, [token]);

  useEffect(() => {
    // A different account must never see the previous account's prediction.
    if (ownerRef.current !== userId) {
      ownerRef.current = userId;
      setState(initial);
    }
    load();
    return () => controllerRef.current?.abort();
  }, [load, userId]);

  // Pick up a prediction made in another tab as soon as this one is shown again.
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  // A prediction was just saved in this tab: reload the saved record immediately.
  useEffect(() => onPredictionSaved(load), [load]);

  return { ...state, refresh: load };
}
