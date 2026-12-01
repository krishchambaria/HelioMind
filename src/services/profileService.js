import { apiClient } from './apiClient';

/*
 * Backend contract (Bearer token, under /profile). Identity comes only from the verified token.
 *  GET   /profile             -> { id, full_name, email, created_at }
 *  PATCH /profile { full_name } -> same shape as GET (full_name: 2-100 characters; no other field is accepted)
 * Email and password are not handled by the backend: they change through Supabase Auth.
 */
export const getProfile = (token, signal) => apiClient.get('/profile', { token, signal });

export const updateProfile = (token, body, signal) => apiClient.patch('/profile', body, { token, signal });
