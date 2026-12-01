import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { onPredictionSaved } from '../services/predictionEvents';
import { getPredictionHistory } from '../services/predictionService';
import { useAuth } from './useAuth';

export const RECORDS_PAGE_SIZE = 10;

/*
 * Every prediction the signed-in user has saved (GET /predictions/history), newest first, one page at a time.
 * status: loading | ready | error | auth. After a failed refresh the last loaded rows stay on screen.
 * A newly saved prediction jumps back to page 1 so it is visible immediately.
 */
const initial = { status: 'loading', items: [], total: 0, message: '' };

function failure(err, previous) {
  const keep = { items: previous.items, total: previous.total };
  if (err instanceof ApiError && err.status === 401) {
    return { ...keep, status: 'auth', message: 'Your session has expired. Sign in again to load your prediction history.' };
  }
  const extra = err instanceof ApiError && typeof err.detail === 'string' && err.detail ? ` (${err.detail})` : '';
  const message = err instanceof ApiError ? `${err.message}${extra}` : 'Unable to reach the backend.';
  return { ...keep, status: 'error', message };
}

export function usePredictionRecords() {
  const { session } = useAuth();
  const token = session?.access_token;
  const userId = session?.user?.id;
  const [state, setState] = useState(initial);
  const [page, setPageState] = useState(0);
  const controllerRef = useRef(null);
  const ownerRef = useRef(userId);
  const pageRef = useRef(0);

  const load = useCallback(
    (targetPage = pageRef.current) => {
      controllerRef.current?.abort();
      if (!token) {
        setState((s) => ({ ...s, status: 'auth', message: 'You are not signed in.' }));
        return;
      }
      const controller = new AbortController();
      controllerRef.current = controller;
      setState((s) => ({ ...s, status: 'loading', message: '' }));
      getPredictionHistory(token, RECORDS_PAGE_SIZE, controller.signal, targetPage * RECORDS_PAGE_SIZE)
        .then((res) => {
          if (controller.signal.aborted) return;
          const total = Number.isFinite(res?.total) ? res.total : (res?.items?.length ?? 0);
          const lastPage = Math.max(0, Math.ceil(total / RECORDS_PAGE_SIZE) - 1);
          if (targetPage > lastPage) {
            // The page no longer exists (records were removed elsewhere): fall back to the last real page.
            pageRef.current = lastPage;
            setPageState(lastPage);
            load(lastPage);
            return;
          }
          setState({ status: 'ready', items: res?.items ?? [], total, message: '' });
        })
        .catch((err) => {
          if (err.name === 'AbortError') return;
          setState((s) => failure(err, s));
        });
    },
    [token],
  );

  const setPage = useCallback(
    (next) => {
      pageRef.current = next;
      setPageState(next);
      load(next);
    },
    [load],
  );

  useEffect(() => {
    // A different account must never see the previous account's records.
    if (ownerRef.current !== userId) {
      ownerRef.current = userId;
      pageRef.current = 0;
      setPageState(0);
      setState(initial);
    }
    load(pageRef.current);
    return () => controllerRef.current?.abort();
  }, [load, userId]);

  // A prediction was just saved in this tab: show it at the top straight away.
  useEffect(
    () =>
      onPredictionSaved(() => {
        pageRef.current = 0;
        setPageState(0);
        load(0);
      }),
    [load],
  );

  const refresh = useCallback(() => load(pageRef.current), [load]);
  const pageCount = Math.max(1, Math.ceil(state.total / RECORDS_PAGE_SIZE));
  return { ...state, page, pageCount, pageSize: RECORDS_PAGE_SIZE, setPage, refresh };
}
