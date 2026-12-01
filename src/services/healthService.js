import { apiClient } from './apiClient';

export const getHealth = (signal) => apiClient.get('/health', { signal });
