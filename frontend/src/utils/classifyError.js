import { ApiError } from '../services/apiClient';

// Maps a failed API call to a section state: 'unavailable' when the endpoint is missing, otherwise 'error'.
export function classify(err) {
  if (err instanceof ApiError && [404, 405, 501].includes(err.status)) {
    return { status: 'unavailable', data: null, message: 'This data is not available from the backend yet.' };
  }
  const message = err instanceof ApiError ? err.message : 'Unable to reach the backend.';
  return { status: 'error', data: null, message };
}
