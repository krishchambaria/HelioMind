import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import LoadingState from '../components/LoadingState';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { formatDateTime, formatNumber } from '../utils/format';

const period = (iso) => {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
};

function TypeBadge({ type }) {
  const earned = type === 'earned';
  const Icon = earned ? ArrowUpRight : ArrowDownLeft;
  return (
    <StatusBadge tone={earned ? 'emerald' : 'amber'}>
      <Icon size={11} /> {earned ? 'Earned' : 'Used'}
    </StatusBadge>
  );
}

export default function TransactionsTable({ transactions, onRetry }) {
  const items = transactions.data ?? [];
  let body;
  if (transactions.status === 'loading' && !transactions.data) body = <LoadingState label="Loading transactions…" />;
  else if (transactions.status === 'error' && !transactions.data) {
    body = (
      <div className="space-y-3 py-4">
        <Alert tone="error">{transactions.message}</Alert>
        <SecondaryButton onClick={onRetry}>Retry</SecondaryButton>
      </div>
    );
  } else if (items.length === 0) {
    body = <EmptyState icon={Receipt} title="No transactions yet" description="Credit transactions appear here after you process a month." />;
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
              {['ID', 'Date', 'Type', 'Energy', 'Credits', 'Period', 'Description'].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id} className="border-b border-helio-border/50 text-helio-text last:border-0">
                <td className="px-3 py-2.5 font-mono text-xs text-helio-muted">#{t.id}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-helio-muted">{formatDateTime(t.date)}</td>
                <td className="px-3 py-2.5"><TypeBadge type={t.type} /></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-helio-cyan">{formatNumber(t.energy_kwh)} kWh</td>
                <td className={`whitespace-nowrap px-3 py-2.5 font-semibold ${t.type === 'earned' ? 'text-helio-emerald' : 'text-helio-amber'}`}>
                  {t.type === 'earned' ? '+' : '−'}{formatNumber(t.credits)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">{period(t.billing_period)}</td>
                <td className="px-3 py-2.5 text-xs text-helio-muted">{t.description ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <SectionCard title="Recent Credit Transactions">
      {transactions.status === 'error' && transactions.data && <div className="mb-3"><Alert tone="error">{transactions.message}</Alert></div>}
      {body}
    </SectionCard>
  );
}
