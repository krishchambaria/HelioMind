import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);

const REMEMBER_KEY = 'helio_remember_me';

export const setRememberMe = (remember) => {
  try {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
};

export const getRememberMe = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) !== '0';
  } catch {
    return true;
  }
};

// Session lives in localStorage when "remember me" is on, otherwise in sessionStorage.
const authStorage = {
  getItem: (key) => {
    try {
      return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      const [target, other] = getRememberMe()
        ? [localStorage, sessionStorage]
        : [sessionStorage, localStorage];
      other.removeItem(key);
      target.setItem(key, value);
    } catch {
      /* storage unavailable */
    }
  },
  removeItem: (key) => {
    try {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    } catch {
      /* storage unavailable */
    }
  },
};

// Anon key only. Service-role keys must never be used in frontend code.
export const supabase = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { storage: authStorage, persistSession: true, autoRefreshToken: true },
    })
  : null;
