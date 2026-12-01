import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getProfile, updateProfile } from '../services/profileService';
import { supabase } from '../services/supabaseClient';
import { useAuth } from './useAuth';

const errMessage = (e) => (e instanceof ApiError ? e.message : 'Unable to reach the backend.');

const fieldErrors = (err) => {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.detail)) return {};
  return Object.fromEntries(
    err.detail.filter((d) => Array.isArray(d.loc)).map((d) => [d.loc[d.loc.length - 1], d.msg]),
  );
};

export function useProfile() {
  const { session } = useAuth();
  const token = session?.access_token;
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const userId = session?.user?.id;

  const [profile, setProfile] = useState({ status: 'loading', data: null, message: '' });
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState(null); // { tone, message }
  const [serverFieldErrors, setServerFieldErrors] = useState({});
  const mounted = useRef(true);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(async (signal) => {
    if (!tokenRef.current) return;
    setProfile((s) => (s.data ? s : { status: 'loading', data: null, message: '' }));
    try {
      const data = await getProfile(tokenRef.current, signal);
      if (mounted.current && !signal?.aborted) setProfile({ status: 'ready', data, message: '' });
    } catch (e) {
      if (signal?.aborted) return;
      if (mounted.current) setProfile((s) => ({ status: 'error', data: s.data, message: errMessage(e) }));
    }
  }, []);

  // Keyed on the user, not the token, so silent token refreshes do not refetch.
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [userId, load]);

  const save = useCallback(async (fullName) => {
    if (inFlight.current) return false; // guards against double submits
    inFlight.current = true;
    setSaving(true);
    setOutcome(null);
    setServerFieldErrors({});
    try {
      const data = await updateProfile(tokenRef.current, { full_name: fullName });
      if (!mounted.current) return true;
      setProfile({ status: 'ready', data, message: '' });
      setOutcome({ tone: 'success', message: 'Profile updated.' });
      // The sidebar reads the name from the auth session; refresh it so it matches the saved profile.
      if (supabase) {
        try { await supabase.auth.refreshSession(); } catch { /* the saved profile is already shown */ }
      }
      return true;
    } catch (e) {
      if (!mounted.current) return false;
      setServerFieldErrors(fieldErrors(e));
      setOutcome({
        tone: 'error',
        message: e instanceof ApiError && e.status === 422 ? 'Please correct the highlighted field.' : errMessage(e),
      });
      return false;
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }, []);

  const reload = useCallback(() => load(), [load]);

  return { profile, saving, outcome, serverFieldErrors, save, reload };
}
