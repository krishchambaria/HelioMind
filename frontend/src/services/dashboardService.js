import { apiClient } from './apiClient';

/*
 * Backend contract (GET, all under /dashboard, Bearer token):
 *  /usage                      -> { as_of, has_data, message, data_range, totals, current_month,
 *                                   credit_valuation, excluded_future_periods, warnings, notes,
 *                                   savings_basis, verified_bill_savings }
 *  /usage/history             -> { as_of, has_data, message, start, end, data_range, months[],
 *                                   excluded_future_periods, warnings }  (months are grouped by the prediction's
 *                                   target year/month, never by when it was created)
 */
const get = (path, token, signal) => apiClient.get(`/dashboard${path}`, { token, signal });

export const getUsage = (token, signal) => get('/usage', token, signal);

export const getUsageHistory = (token, signal) => get('/usage/history', token, signal);
