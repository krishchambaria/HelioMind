import { Receipt } from 'lucide-react';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import LoadingState from '../components/LoadingState';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { formatINR, formatNumber } from '../utils/format';

const HEAD = ['Billing period', 'Calculated on', 'Solar generation', 'Consumption', 'Credits used', 'Tariff', 'Savings', 'Grid required'];

const calculatedOn = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function SavingsHistory({ history, filtered, onRetry }) {
  const items = history.data?.items ?? [];
  let body;
  if (history.status === 'loading' && !history.data) body = <LoadingState label="Loading savings history…" />;
  else if (history.status === 'error' && !history.data) {
    body = (
      <div className="space-y-3 py-4">
        <Alert tone="error">{history.message}</Alert>
        <SecondaryButton onClick={onRetry}>Retry</SecondaryButton>
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState icon={Receipt} title="No Data Available"
        description={filtered ? 'No savings records match the selected month and year.' : 'Calculated savings records appear here.'} />
    );
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead>
            <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
              {HEAD.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} className="border-b border-helio-border/50 text-helio-text last:border-0">
                <td className="whitespace-nowrap px-3 py-2.5 font-medium">{r.label}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-helio-muted">{calculatedOn(r.calculated_at)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-helio-amber">{formatNumber(r.generation_kwh)} kWh</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-helio-cyan">{formatNumber(r.consumption_kwh)} kWh</td>
                <td className="whitespace-nowrap px-3 py-2.5">{formatNumber(r.credits_used)}</td>
                <td className="whitespace-nowrap px-3 py-2.5">₹{formatNumber(r.tariff_per_kwh)}/kWh</td>
                <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-helio-emerald">{formatINR(r.savings_inr)}</td>
                <td className="whitespace-nowrap px-3 py-2.5">{formatNumber(r.grid_energy_kwh)} kWh</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <SectionCard title="Savings History / Recent Records"
      actions={history.data && <span className="font-mono text-[11px] text-helio-muted">{items.length} of {history.data.total}</span>}>
      {history.status === 'error' && history.data && <div className="mb-3"><Alert tone="error">{history.message}</Alert></div>}
      {body}
    </SectionCard>
  );
}
