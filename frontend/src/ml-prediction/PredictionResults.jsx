import Alert from '../components/Alert';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import { formatINR, formatNumber } from '../utils/format';
import { MONTHS } from './constants';

export default function PredictionResults({ result }) {
  const deficit = result.balance_status === 'deficit';
  const tone = { surplus: 'emerald', deficit: 'red', balanced: 'muted' }[result.balance_status];
  const cards = [
    { label: 'Predicted Generation', value: formatNumber(result.generation_kwh), unit: 'kWh', accent: 'amber' },
    { label: 'Expected Consumption', value: formatNumber(result.consumption_kwh), unit: 'kWh', accent: 'cyan' },
    { label: 'Energy Balance', value: formatNumber(result.balance_kwh), unit: 'kWh', accent: deficit ? 'red' : 'emerald' },
    { label: 'Credits Used', value: formatNumber(result.credits_used), unit: 'pts', accent: 'cyan' },
    { label: 'Remaining Credits', value: formatNumber(result.credits_remaining), unit: 'pts', accent: 'emerald' },
    { label: 'Grid Energy Required', value: formatNumber(result.grid_energy_kwh), unit: 'kWh', accent: result.grid_energy_kwh > 0 ? 'red' : 'emerald' },
    { label: 'Estimated Savings', value: formatINR(result.savings_inr), accent: 'emerald' },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-helio-muted">
          Prediction for {MONTHS[result.month - 1]} {result.year}
        </h2>
        <StatusBadge tone={tone} dot>{result.balance_status}</StatusBadge>
      </div>
      {result.warning && <Alert tone="info">{result.warning}</Alert>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {cards.map((c) => <MetricCard key={c.label} {...c} />)}
      </div>
    </div>
  );
}
