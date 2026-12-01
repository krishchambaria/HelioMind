import { RefreshCw } from 'lucide-react';
import Alert from '../components/Alert';
import LoadingState from '../components/LoadingState';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import AnalyticsCharts from '../analytics/AnalyticsCharts';
import AnalyticsMetrics from '../analytics/AnalyticsMetrics';
import ReportsPanel from '../analytics/ReportsPanel';
import { useAnalytics } from '../hooks/useAnalytics';

const MonthInput = ({ label, value, onChange }) => (
  <div>
    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</label>
    <input type="month" value={value} onChange={(e) => onChange(e.target.value)} placeholder="YYYY-MM" pattern="\d{4}-\d{2}"
      className="w-40 rounded-xl border border-helio-border bg-helio-bg px-3 py-2 text-sm text-helio-text [color-scheme:dark] focus:border-helio-cyan/60 focus:outline-none" />
  </div>
);

export default function Analytics() {
  const { range, setRange, rangeError, reportPeriod, setReportPeriod, summary, monthly, yearly, report, refresh } = useAnalytics();
  const refreshing = [summary, monthly, yearly, report].some((s) => s.status === 'loading' && s.data);
  const filtered = Boolean(range.start || range.end);

  return (
    <>
      <PageHeader
        title="Analytics & Reports"
        subtitle="Energy, savings and credit performance from your stored records"
        actions={
          <>
            <StatusBadge tone="amber" dot>ML-predicted · calculated</StatusBadge>
            <SecondaryButton onClick={refresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </SecondaryButton>
          </>
        }
      />

      <div className="mb-4 space-y-3">
        <Alert tone="info">
          Generation is ML-predicted, not measured. Savings are calculated estimates, not verified electricity-bill savings.
        </Alert>
        <div className="flex flex-wrap items-end gap-3">
          <MonthInput label="From month" value={range.start} onChange={(start) => setRange((r) => ({ ...r, start }))} />
          <MonthInput label="To month" value={range.end} onChange={(end) => setRange((r) => ({ ...r, end }))} />
          {filtered && <SecondaryButton onClick={() => setRange({ start: '', end: '' })}>Clear range</SecondaryButton>}
        </div>
        <Alert tone="error">{rangeError}</Alert>
      </div>

      {summary.status === 'error' && (
        <div className="mb-4 space-y-3">
          <Alert tone="error">{summary.message}</Alert>
          <SecondaryButton onClick={refresh}>Retry</SecondaryButton>
        </div>
      )}
      {summary.status === 'loading' && !summary.data ? (
        <SectionCard><LoadingState label="Loading analytics…" /></SectionCard>
      ) : (
        (summary.data || summary.status === 'error') && <AnalyticsMetrics data={summary.data} />
      )}

      <div className="mt-4"><AnalyticsCharts monthly={monthly} yearly={yearly} onRetry={refresh} /></div>
      <div className="mt-4">
        <ReportsPanel report={report} period={reportPeriod} onPeriod={setReportPeriod} onRetry={refresh} />
      </div>
    </>
  );
}
