import { MONTHS } from '../ml-prediction/constants';
import { formatINR, formatNumber } from '../utils/format';

/*
 * Single source of truth for the Dashboard: the signed-in user's saved prediction records
 * (GET /predictions/history, i.e. `prediction_history`). The summary cards, the four graphs and the
 * Historical Records table are all derived from the same array, so they cannot disagree.
 *
 *  - year / month        = the TARGET billing period taken from the prediction inputs
 *  - created_at          = when the prediction was actually made (never used to pick a month)
 *  - one point per target month: if a month was predicted more than once, the most recent prediction
 *    for that month is the one plotted and totalled, so nothing is counted twice. The table keeps every record.
 */

// Numbers may arrive as strings (numeric/decimal columns). null, undefined, '' and non-numbers mean "not recorded".
export const toNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

const round2 = (n) => Math.round(n * 100) / 100;
const time = (v) => {
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
};

export const MISSING = '—';

export const fmtKwh = (v) => (toNum(v) === null ? MISSING : formatNumber(toNum(v)));
export const fmtCredits = (v) => (toNum(v) === null ? MISSING : formatNumber(toNum(v)));
export const fmtRupee = (v) => {
  const n = toNum(v);
  if (n === null) return MISSING;
  return n === 0 ? '₹0' : formatINR(n);
};
export const fmtBalance = (v) => {
  const n = toNum(v);
  if (n === null) return MISSING;
  return `${n > 0 ? '+' : ''}${formatNumber(n)}`;
};

export function fmtPredictionDate(value) {
  const t = time(value);
  if (t === null) return MISSING;
  return new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function period(r) {
  const year = toNum(r?.year);
  const month = toNum(r?.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

// "February 2026", or the missing marker when the record has no valid target period.
export function targetLabel(r) {
  const p = period(r);
  return p ? `${MONTHS[p.month - 1]} ${p.year}` : MISSING;
}

export function sortNewestFirst(items) {
  return [...items].sort((a, b) => {
    const ta = time(a?.created_at);
    const tb = time(b?.created_at);
    if (ta === null && tb === null) return 0;
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  });
}

// Chronological monthly series, one point per target month. `sortedNewestFirst` must be newest first.
export function monthlySeries(sortedNewestFirst) {
  const byKey = new Map();
  for (const r of sortedNewestFirst) {
    const p = period(r);
    if (!p) continue;
    const key = p.year * 12 + (p.month - 1);
    const existing = byKey.get(key);
    if (existing) {
      existing.predictionCount += 1; // an older prediction for the same month: not plotted, not totalled
      continue;
    }
    byKey.set(key, {
      key,
      year: p.year,
      month: p.month,
      label: `${MONTHS[p.month - 1].slice(0, 3)} ${p.year}`,
      fullLabel: `${MONTHS[p.month - 1]} ${p.year}`,
      consumption: toNum(r.consumption_kwh),
      generation: toNum(r.generation_kwh),
      credits: toNum(r.credits_used),
      savings: toNum(r.savings_inr),
      predictedAt: r.created_at,
      predictionCount: 1,
    });
  }
  return [...byKey.values()].sort((a, b) => a.key - b.key);
}

// Totals over the monthly series. Missing values are skipped (never counted as data); no records gives 0.
export function summarize(series, now = new Date()) {
  const nowKey = now.getFullYear() * 12 + now.getMonth();
  const sum = (field) => {
    let total = 0;
    let months = 0;
    for (const m of series) {
      if (m[field] === null) continue;
      total += m[field];
      months += 1;
    }
    return { total: round2(total), months };
  };
  return {
    generation: sum('generation'),
    consumption: sum('consumption'),
    credits: sum('credits'),
    savings: sum('savings'),
    monthCount: series.length,
    upcomingMonths: series.filter((m) => m.key > nowKey).length,
  };
}
