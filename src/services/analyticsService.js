import { apiClient } from './apiClient';

/*
 * Backend contract (Bearer token, under /analytics). Optional ?start_date&end_date (month granularity).
 * Generation is ML-PREDICTED, savings are CALCULATED estimates; unavailable values are null.
 *  GET /summary  -> { months_count, generation_kwh, consumption_kwh, net_balance_kwh, surplus_kwh, deficit_kwh,
 *                     grid_energy_kwh, savings_inr, credits_earned, credits_used, credits_remaining, energy_covered_pct,
 *                     measured_generation_kwh: null, first_period, last_period }
 *  GET /monthly  -> { months: [{ month, label, has_savings_record, generation_kwh, consumption_kwh, surplus_kwh,
 *                     deficit_kwh, grid_energy_kwh, savings_inr, credits_earned, credits_used, credits_balance }] }
 *  GET /yearly   -> { years: [{ year, months_count, ...totals, credits_closing_balance }] }
 *  GET /reports?period=monthly|yearly -> { period, generated_at, start, end, monthly|yearly, totals, notes }
 */
const query = (params) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== '' && v != null && q.set(k, v));
  const s = q.toString();
  return s ? `?${s}` : '';
};

const get = (path) => (token, params, signal) => apiClient.get(`${path}${query(params)}`, { token, signal });

export const getAnalyticsSummary = get('/analytics/summary');
export const getAnalyticsMonthly = get('/analytics/monthly');
export const getAnalyticsYearly = get('/analytics/yearly');
export const getAnalyticsReport = get('/analytics/reports');
