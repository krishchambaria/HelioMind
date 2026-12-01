const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateEmail = (email) => {
  if (!email.trim()) return 'Email is required';
  if (!EMAIL_RE.test(email.trim())) return 'Enter a valid email address';
  return '';
};

export const validatePassword = (password) => {
  if (!password) return 'Password is required';
  if (password.length < 8) return 'Use at least 8 characters';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return 'Include upper-case, lower-case and a number';
  }
  return '';
};

export const validateFullName = (name) => {
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Full name is required';
  if (trimmed.length > 100) return 'Use at most 100 characters';
  return '';
};

export const validateConfirm = (password, confirm) => {
  if (!confirm) return 'Confirm your password';
  return password === confirm ? '' : 'Passwords do not match';
};

// ML prediction form. Bounds mirror the backend schema.
export const validatePredictionForm = (v) => {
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

  const credits = num(v.existing_credits);
  if (!Number.isFinite(credits)) errors.existing_credits = 'Enter existing credits (0 if none)';
  else if (credits < 0) errors.existing_credits = 'Must not be negative';
  else if (credits > 1_000_000) errors.existing_credits = 'Value is too large';

  const tariff = num(v.tariff_per_kwh);
  if (!Number.isFinite(tariff)) errors.tariff_per_kwh = 'Tariff is required';
  else if (tariff <= 0) errors.tariff_per_kwh = 'Must be greater than 0';
  else if (tariff > 1000) errors.tariff_per_kwh = 'Must be at most ₹1000/kWh';

  return errors;
};
