const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

const isMissing = (v) => v === null || v === undefined || Number.isNaN(Number(v));

const num3 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

export const formatNumber = (v, digits = 2) =>
  isMissing(v) ? '—' : (digits === 3 ? num3 : num).format(Number(v));
export const formatINR = (v) => (isMissing(v) ? '—' : inr.format(Number(v)));

export const formatDateTime = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const formatLongDate = (d = new Date()) =>
  d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Percent change vs the previous period; null when no usable history exists.
export const pctChange = (current, previous) => {
  if (isMissing(current) || isMissing(previous) || Number(previous) === 0) return null;
  return ((Number(current) - Number(previous)) / Math.abs(Number(previous))) * 100;
};
