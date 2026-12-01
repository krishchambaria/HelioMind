export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const MONTH_SHORT = MONTHS.map((m) => m.slice(0, 3));

export const DEFAULT_TARIFF = '8';

export const yearOptions = (now = new Date().getFullYear()) =>
  Array.from({ length: 13 }, (_, i) => now - 2 + i);
