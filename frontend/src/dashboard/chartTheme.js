// Shared Recharts theme — mirrors the tokens in tailwind.config.js.
export const chartColors = {
  generated: '#D2FF00', // accent (lime)
  consumed: '#DDE1D2', // secondary (pale sage)
  surplus: '#9CC28A', // positive
  deficit: '#E8907E', // negative
  muted: '#A9AE9C',
  grid: '#41473A',
  axis: '#A9AE9C',
};

export const tooltipStyle = {
  contentStyle: {
    background: '#2F3427',
    border: '1px solid #41473A',
    borderRadius: 10,
    boxShadow: 'none',
    fontSize: 12,
    color: '#F4F4ED',
  },
  labelStyle: { color: '#A9AE9C' },
  cursor: { fill: 'rgba(221,225,210,0.06)' },
};
