import { apiClient } from './apiClient';

/*
 * Backend contract (Bearer token, under /savings). All figures are CALCULATED estimates (basis: "calculated"),
 * never verified bill savings. Missing data is null.
 *  GET  /summary?year             -> { total_savings, cumulative_savings, this_month_savings, current_month_label,
 *                                      direct_solar_savings, credit_savings, credits_used, grid_energy_avoided_kwh,
 *                                      remaining_grid_kwh, estimated_grid_cost, cost_without_solar, record_count,
 *                                      available_years, latest_period, verified_bill_savings: null }
 *  GET  /history?year&month&limit&offset -> { items: [record], total }
 *  GET  /monthly?year             -> { months: [{ month, label, generation_kwh, consumption_kwh, direct_savings_inr,
 *                                      credit_savings_inr, savings_inr, grid_cost_inr, cost_without_solar_inr,
 *                                      cumulative_savings_inr }] }
 *  POST /calculate { year, month, consumption_kwh, tariff_per_kwh } -> { duplicate, record, message }
 */
const query = (params) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== '' && v != null && q.set(k, v));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const getSavingsSummary = (token, { year }, signal) =>
  apiClient.get(`/savings/summary${query({ year })}`, { token, signal });

export const getSavingsHistory = (token, { year, month, limit = 100 }, signal) =>
  apiClient.get(`/savings/history${query({ year, month, limit })}`, { token, signal });

export const getSavingsMonthly = (token, { year }, signal) =>
  apiClient.get(`/savings/monthly${query({ year })}`, { token, signal });

export const calculateSavings = (token, body, signal) => apiClient.post('/savings/calculate', body, { token, signal });
