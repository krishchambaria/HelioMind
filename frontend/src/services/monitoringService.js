import { apiClient } from './apiClient';

const get = (path, token, signal) => apiClient.get(`/monitoring${path}`, { token, signal });

export const getCurrentReading = (token, signal) => get('/current', token, signal);
export const getMonitoringStatus = (token, signal) => get('/status', token, signal);

// params: { start?: ISO string, end?: ISO string, limit?: number, offset?: number }
export const getReadingHistory = (token, params = {}, signal) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const query = qs.toString();
  return get(`/history${query ? `?${query}` : ''}`, token, signal);
};

export const getSolarChannel = (token, signal) => apiClient.get('/monitoring/channel', { token, signal });
export const saveSolarChannel = (token, body) => apiClient.put('/monitoring/channel', body, { token });
export const disconnectSolarChannel = (token) => apiClient.delete('/monitoring/channel', { token });
