const numberFormats = {};
const numberFormat = (digits) => {
  if (!numberFormats[digits]) numberFormats[digits] = new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits });
  return numberFormats[digits];
};
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

const isMissing = (v) => v === null || v === undefined || Number.isNaN(Number(v));

export const formatNumber = (v, digits = 2) => (isMissing(v) ? 'N/A' : numberFormat(digits).format(Number(v)));
export const formatINR = (v) => (isMissing(v) ? 'N/A' : inr.format(Number(v)));

export const formatDateTime = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'N/A'
    : d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const formatLongDate = (d = new Date()) =>
  d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Percent change vs the previous period; null when no usable history exists.
export const pctChange = (current, previous) => {
  if (isMissing(current) || isMissing(previous) || Number(previous) === 0) return null;
  return ((Number(current) - Number(previous)) / Math.abs(Number(previous))) * 100;
};
