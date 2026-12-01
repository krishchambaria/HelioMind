// Mirrors the backend CreditProcessRequest bounds.
export const validateCreditForm = (v) => {
  const errors = {};
  const num = (x) => (String(x).trim() === '' ? NaN : Number(x));

  const year = num(v.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) errors.year = 'Select a year between 2000 and 2100';
  const month = num(v.month);
  if (!Number.isInteger(month) || month < 1 || month > 12) errors.month = 'Select a month';

  const usage = num(v.consumption_kwh);
  if (!Number.isFinite(usage)) errors.consumption_kwh = 'Monthly usage is required';
  else if (usage < 0) errors.consumption_kwh = 'Must not be negative';
  else if (usage > 1_000_000) errors.consumption_kwh = 'Value is too large';

  const tariff = num(v.tariff_per_kwh);
  if (!Number.isFinite(tariff)) errors.tariff_per_kwh = 'Tariff is required';
  else if (tariff <= 0) errors.tariff_per_kwh = 'Must be greater than 0';
  else if (tariff > 1000) errors.tariff_per_kwh = 'Must be at most ₹1000/kWh';
  return errors;
};
