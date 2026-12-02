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

// The backend serves every route under /api/v1 (see backend API_PREFIX). A bare origin such as
// https://<service>.onrender.com sends requests to /monitoring/..., /health, ... which all answer 404. Console hint only.
try {
  if (apiBaseUrl && new URL(apiBaseUrl).pathname === '/') {
    console.warn(
      `[HelioMind] VITE_API_BASE_URL (${apiBaseUrl}) has no path. The API is normally served under /api/v1, ` +
        'so it should usually end with /api/v1. If every page reports "API Offline" or "not available from the backend", this is why.',
    );
  }
} catch {
  /* relative or invalid URL: nothing to check */
}
