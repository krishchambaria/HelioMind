import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import {
  getAnalyticsMonthly,
  getAnalyticsReport,
  getAnalyticsSummary,
  getAnalyticsYearly,
} from '../services/analyticsService';
import { useAuth } from './useAuth';

const loading = { status: 'loading', data: null, message: '' };
const errMessage = (e) => (e instanceof ApiError ? e.message : 'Unable to reach the backend.');
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// 'YYYY-MM' -> first / last day of the month (the backend works at month granularity).
const startDate = (m) => (MONTH_RE.test(m) ? `${m}-01` : '');
const endDate = (m) => {
  if (!MONTH_RE.test(m)) return '';
  const [y, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
};

export function useAnalytics() {
  const { session } = useAuth();
  const token = session?.access_token;
  const [range, setRange] = useState({ start: '', end: '' });
  const [reportPeriod, setReportPeriod] = useState('monthly');
  const [summary, setSummary] = useState(loading);
  const [monthly, setMonthly] = useState(loading);
  const [yearly, setYearly] = useState(loading);
  const [report, setReport] = useState(loading);
  const mounted = useRef(true);
  const seq = useRef({ summary: 0, monthly: 0, yearly: 0, report: 0 });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const rangeError =
    (range.start && !MONTH_RE.test(range.start)) || (range.end && !MONTH_RE.test(range.end))
      ? 'Enter months as YYYY-MM'
      : range.start && range.end && range.start > range.end
        ? 'The start month must not be after the end month'
        : '';

  // A newer request always wins over a slower, older one.
  const load = useCallback(async (name, setter, fetcher) => {
    const id = ++seq.current[name];
    setter((s) => (s.data ? s : loading));
    try {
      const data = await fetcher();
      if (mounted.current && id === seq.current[name]) setter({ status: 'ready', data, message: '' });
    } catch (e) {
      if (mounted.current && id === seq.current[name]) {
        setter((s) => ({ status: 'error', data: s.data, message: errMessage(e) }));
      }
    }
  }, []);

  const refresh = useCallback(() => {
    if (!token || rangeError) return Promise.resolve();
    const p = { start_date: startDate(range.start), end_date: endDate(range.end) };
    return Promise.all([
      load('summary', setSummary, () => getAnalyticsSummary(token, p)),
      load('monthly', setMonthly, () => getAnalyticsMonthly(token, p)),
      load('yearly', setYearly, () => getAnalyticsYearly(token, p)),
      load('report', setReport, () => getAnalyticsReport(token, { ...p, period: reportPeriod })),
    ]);
  }, [token, range, rangeError, reportPeriod, load]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    range, setRange, rangeError, reportPeriod, setReportPeriod,
    summary, monthly, yearly, report, refresh,
  };
}
