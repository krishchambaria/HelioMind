import { apiClient } from './apiClient';

/*
 * Backend contract (Bearer token, under /credits):
 *  GET  /summary                      -> { balance, total_earned, total_used, earned_this_month, used_this_month,
 *                                          surplus_kwh_converted, deficit_kwh_covered, credits_per_kwh, transaction_count }
 *  GET  /transactions?limit&offset&type -> { items: [{ id, user_id, date, type, energy_kwh, credits, billing_period, description }], total }
 *  GET  /monthly-history?months       -> { months: [{ month, label, earned, used, net }], balance_series: [{ date, balance, type, credits }] }
 *  POST /process  { year, month, consumption_kwh, tariff_per_kwh } -> { duplicate, recorded, balance, settlement, transaction, message }
 */
export const getCreditSummary = (token, signal) => apiClient.get('/credits/summary', { token, signal });

export const getCreditTransactions = (token, limit = 15, signal) =>
  apiClient.get(`/credits/transactions?limit=${limit}`, { token, signal });

export const getCreditMonthlyHistory = (token, months = 12, signal) =>
  apiClient.get(`/credits/monthly-history?months=${months}`, { token, signal });

export const processCredits = (token, body, signal) => apiClient.post('/credits/process', body, { token, signal });
