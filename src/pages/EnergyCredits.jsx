import { RefreshCw } from 'lucide-react';
import Alert from '../components/Alert';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { useEnergyCredits } from '../hooks/useEnergyCredits';
import BalanceSummary from '../energy-credits/BalanceSummary';
import CreditCharts from '../energy-credits/CreditCharts';
import ProcessCreditsForm from '../energy-credits/ProcessCreditsForm';
import TransactionsTable from '../energy-credits/TransactionsTable';

export default function EnergyCredits() {
  const { summary, transactions, monthly, processing, outcome, serverFieldErrors, process, refresh } =
    useEnergyCredits();
  const refreshing = [summary, transactions, monthly].some((s) => s.status === 'loading' && s.data);

  return (
    <>
      <PageHeader
        title="Energy Credits"
        subtitle="Surplus solar energy banked as credits and applied against deficits"
        actions={
          <>
            <StatusBadge tone="emerald" dot>Ledger-based</StatusBadge>
            <SecondaryButton onClick={refresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </SecondaryButton>
          </>
        }
      />

      {summary.status === 'error' && (
        <div className="mb-4 space-y-3">
          <Alert tone="error">{summary.message}</Alert>
          <SecondaryButton onClick={refresh}>Retry</SecondaryButton>
        </div>
      )}
      {summary.status === 'loading' && !summary.data ? (
        <SectionCard><LoadingState label="Loading credits…" /></SectionCard>
      ) : (
        summary.data && <BalanceSummary data={summary.data} />
      )}

      <div className="mt-4"><CreditCharts monthly={monthly} onRetry={refresh} /></div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-1">
          <ProcessCreditsForm onSubmit={process} processing={processing} outcome={outcome} serverErrors={serverFieldErrors} />
        </div>
        <div className="xl:col-span-2">
          <TransactionsTable transactions={transactions} onRetry={refresh} />
        </div>
      </div>
    </>
  );
}
