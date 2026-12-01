const DEV_API = 'http://localhost:8000/api/v1';

// An empty VITE_API_BASE_URL falls back to the local backend in development only.
// In production builds it must be set (e.g. https://<service>.onrender.com/api/v1).
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? DEV_API : '')).replace(/\/+$/, '');

export const env = {
  apiBaseUrl,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
};

export const isApiConfigured = Boolean(apiBaseUrl);
