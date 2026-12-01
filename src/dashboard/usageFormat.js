import { formatINR, formatNumber } from '../utils/format';

export const isMissing = (v) => v === null || v === undefined || Number.isNaN(Number(v));

export const fmtKwh = (v) => (isMissing(v) ? 'Not recorded' : `${formatNumber(v)} kWh`);
export const fmtCredits = (v) => (isMissing(v) ? 'Not recorded' : formatNumber(v));
export const fmtInr = (v) => (isMissing(v) ? 'Not recorded' : formatINR(v));

export const SOURCE_LABELS = {
  savings_record: 'Savings record',
  saved_prediction: 'Saved prediction',
  credit_ledger: 'Credit ledger',
};

export const sourceLabel = (s) => SOURCE_LABELS[s] ?? s;
