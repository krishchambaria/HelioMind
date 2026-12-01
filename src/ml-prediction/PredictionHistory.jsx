import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import LoadingState from '../components/LoadingState';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { formatDateTime, formatINR, formatNumber } from '../utils/format';
import { MONTHS } from './constants';

const kwh = (v) => (v === null || v === undefined ? 'Not recorded' : `${formatNumber(v)} kWh`);

export default function PredictionHistory({ history, onRetry }) {
  const items = history.data ?? [];
  let body;
  if (history.status === 'loading' && !history.data) body = <LoadingState label="Loading history…" />;
  else if (history.status === 'error') {
    body = (
      <div className="space-y-3 py-4">
        <Alert tone="error">{history.message}</Alert>
        <SecondaryButton onClick={onRetry}>Retry</SecondaryButton>
      </div>
    );
  } else if (items.length === 0) {
    body = <EmptyState title="No predictions yet" description="Run a prediction and it will be saved here." />;
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
              {['Year', 'Month', 'Generation', 'Consumption', 'Savings', 'Saved on'].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} className="border-b border-helio-border/50 text-helio-text last:border-0">
                <td className="px-3 py-2.5">{r.year}</td>
                <td className="px-3 py-2.5">{MONTHS[r.month - 1] ?? r.month}</td>
                <td className="px-3 py-2.5 text-helio-amber">{formatNumber(r.generation_kwh)} kWh</td>
                <td className="px-3 py-2.5 text-helio-cyan">{kwh(r.consumption_kwh)}</td>
                <td className="px-3 py-2.5 text-helio-emerald">{r.savings_inr === null || r.savings_inr === undefined ? 'Not recorded' : formatINR(r.savings_inr)}</td>
                <td className="px-3 py-2.5 text-helio-muted">{formatDateTime(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return <SectionCard title="Prediction History">{body}</SectionCard>;
}
