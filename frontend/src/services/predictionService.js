import { apiClient } from './apiClient';

/*
 * Backend contract (Bearer token, under /predictions):
 *  POST /monthly     body { year, month, consumption_kwh, existing_credits, tariff_per_kwh }
 *  GET  /history?limit&offset -> { items: [{ id, created_at, year, month, generation_kwh, consumption_kwh, balance_kwh,
 *                                 credits_used, savings_inr, ... }], total, limit, offset }  (newest first, own records only;
 *                                 year/month = target billing period, created_at = when the prediction was made;
 *                                 values that were not stored are null)
 *  GET  /model-info  -> { name, implementation, base_estimators, final_estimator, features, metrics|null }
 */
export const predictMonthly = (token, body, signal) =>
  apiClient.post('/predictions/monthly', body, { token, signal });

export const getPredictionHistory = (token, limit = 20, signal, offset = 0) =>
  apiClient.get(`/predictions/history?limit=${limit}&offset=${offset}`, { token, signal });

export const getModelInfo = (token, signal) => apiClient.get('/predictions/model-info', { token, signal });

// GET /predictions/latest -> { item: { id, created_at, year, month, consumption_kwh, existing_credits, tariff_per_kwh,
//   generation_kwh, balance_kwh, balance_status, credits_used, credits_remaining, grid_energy_kwh, savings_inr } | null }
// item is null when the signed-in user has not made a prediction yet.
export const getLatestPrediction = (token, signal) => apiClient.get('/predictions/latest', { token, signal });
