import { RefreshCw } from 'lucide-react';
import Alert from '../components/Alert';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { useSavings } from '../hooks/useSavings';
import { MONTHS } from '../ml-prediction/constants';
import CalculateSavingsForm from '../savings/CalculateSavingsForm';
import MonthlyBreakdown from '../savings/MonthlyBreakdown';
import SavingsCharts from '../savings/SavingsCharts';
import SavingsHistory from '../savings/SavingsHistory';
import SavingsMetrics from '../savings/SavingsMetrics';
import SelectInput from '../savings/SelectInput';

export default function Savings() {
  const { filters, setYear, setMonth, clearFilters, summary, history, monthly, calculating, outcome,
    serverFieldErrors, calculate, refresh } = useSavings();
  const refreshing = [summary, history, monthly].some((s) => s.status === 'loading' && s.data);
  const years = summary.data?.available_years ?? [];
  const filtered = Boolean(filters.year || filters.month);

  return (
    <>
      <PageHeader
        title="Savings"
        subtitle="Estimated savings from solar generation and energy credits"
        actions={
          <>
            <StatusBadge tone="amber" dot>Calculated · not verified</StatusBadge>
            <SecondaryButton onClick={refresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </SecondaryButton>
          </>
        }
      />

      <div className="mb-4 space-y-3">
        <Alert tone="info">
          Figures are calculated estimates from ML generation, your entered usage and tariff, and your credit ledger. They are
          not verified electricity-bill savings (verified bill savings: No Data Available).
        </Alert>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-36">
            <SelectInput label="Filter by year" compact value={filters.year} onChange={(e) => setYear(e.target.value)}>
              <option value="">All years</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </SelectInput>
          </div>
          <div className="w-40">
            <SelectInput label="Filter by month" compact value={filters.month} disabled={!filters.year}
              onChange={(e) => setMonth(e.target.value)}>
              <option value="">All months</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </SelectInput>
          </div>
          {filtered && <SecondaryButton onClick={clearFilters}>Clear filters</SecondaryButton>}
        </div>
      </div>

      {summary.status === 'error' && (
        <div className="mb-4 space-y-3">
          <Alert tone="error">{summary.message}</Alert>
          <SecondaryButton onClick={refresh}>Retry</SecondaryButton>
        </div>
      )}
      {summary.status === 'loading' && !summary.data ? (
        <SectionCard><LoadingState label="Loading savings…" /></SectionCard>
      ) : (
        (summary.data || summary.status === 'error') && <SavingsMetrics data={summary.data} />
      )}

      <div className="mt-4"><SavingsCharts monthly={monthly} onRetry={refresh} /></div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-1">
          <CalculateSavingsForm onSubmit={calculate} calculating={calculating} outcome={outcome} serverErrors={serverFieldErrors} />
        </div>
        <div className="xl:col-span-2"><MonthlyBreakdown monthly={monthly} onRetry={refresh} /></div>
      </div>

      <div className="mt-4"><SavingsHistory history={history} filtered={filtered} onRetry={refresh} /></div>
    </>
  );
}
