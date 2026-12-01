import { apiClient } from './apiClient';

const base = '/tracker';

export const getTrackerStatus = (token, signal) => apiClient.get(`${base}/status`, { token, signal });
export const getTrackerPosition = (token, signal) => apiClient.get(`${base}/position`, { token, signal });

export const getTrackerHistory = (token, { limit = 60, offset = 0 } = {}, signal) =>
  apiClient.get(`${base}/history?limit=${limit}&offset=${offset}`, { token, signal });

export const setTrackerMode = (token, mode) => apiClient.post(`${base}/mode`, { mode }, { token });
export const setTrackerPosition = (token, azimuth, elevation) =>
  apiClient.post(`${base}/position`, { azimuth, elevation }, { token });
