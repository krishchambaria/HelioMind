import { formatNumber } from '../utils/format';

const kwh = (v) => (v == null ? '—' : formatNumber(v));
const inr = (v) => (v == null ? '—' : `₹${formatNumber(v)}`);
const pct = (v) => (v == null ? '—' : `${formatNumber(v)}%`);

// One definition drives both the on-screen/print table and the CSV export. `csv` is the raw value.
export const REPORT_COLUMNS = {
  monthly: [
    { key: 'label', head: 'Month', csv: 'Month', show: (v) => v },
    { key: 'generation_kwh', head: 'Generation (ML-predicted)', csv: 'Generation - ML-predicted (kWh)', show: kwh },
    { key: 'consumption_kwh', head: 'Consumption', csv: 'Consumption (kWh)', show: kwh },
    { key: 'surplus_kwh', head: 'Surplus', csv: 'Surplus (kWh)', show: kwh },
    { key: 'deficit_kwh', head: 'Deficit', csv: 'Deficit (kWh)', show: kwh },
    { key: 'grid_energy_kwh', head: 'Grid energy', csv: 'Grid energy (kWh)', show: kwh },
    { key: 'savings_inr', head: 'Savings (calculated)', csv: 'Savings - calculated estimate (INR)', show: inr },
    { key: 'credits_earned', head: 'Credits earned', csv: 'Credits earned', show: kwh },
    { key: 'credits_used', head: 'Credits used', csv: 'Credits used', show: kwh },
    { key: 'credits_balance', head: 'Credit balance', csv: 'Credit balance (month end)', show: kwh },
  ],
  yearly: [
    { key: 'year', head: 'Year', csv: 'Year', show: (v) => v },
    { key: 'months_count', head: 'Months', csv: 'Months with records', show: (v) => v },
    { key: 'generation_kwh', head: 'Generation (ML-predicted)', csv: 'Generation - ML-predicted (kWh)', show: kwh },
    { key: 'consumption_kwh', head: 'Consumption', csv: 'Consumption (kWh)', show: kwh },
    { key: 'surplus_kwh', head: 'Surplus', csv: 'Surplus (kWh)', show: kwh },
    { key: 'deficit_kwh', head: 'Deficit', csv: 'Deficit (kWh)', show: kwh },
    { key: 'grid_energy_kwh', head: 'Grid energy', csv: 'Grid energy (kWh)', show: kwh },
    { key: 'savings_inr', head: 'Savings (calculated)', csv: 'Savings - calculated estimate (INR)', show: inr },
    { key: 'credits_earned', head: 'Credits earned', csv: 'Credits earned', show: kwh },
    { key: 'credits_used', head: 'Credits used', csv: 'Credits used', show: kwh },
    { key: 'credits_closing_balance', head: 'Closing balance', csv: 'Credit balance (year end)', show: kwh },
    { key: 'energy_covered_pct', head: 'Demand covered', csv: 'Consumption covered by solar + credits (%)', show: pct },
  ],
};

const cell = (v) => {
  if (v == null) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // spreadsheet formula guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function buildCsv(period, rows, notes = []) {
  const cols = REPORT_COLUMNS[period];
  const lines = [cols.map((c) => cell(c.csv)).join(',')];
  rows.forEach((r) => lines.push(cols.map((c) => cell(r[c.key])).join(',')));
  notes.forEach((n) => lines.push(cell(`Note: ${n}`)));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsv(filename, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
