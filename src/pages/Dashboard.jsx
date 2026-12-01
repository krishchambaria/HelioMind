import { useMemo } from 'react';
import Alert from '../components/Alert';
import LoadingState from '../components/LoadingState';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import HistoricalRecords from '../dashboard/HistoricalRecords';
import LatestPrediction from '../dashboard/LatestPrediction';
import { monthlySeries, summarize } from '../dashboard/records';
import { CreditsSavingsOverview, EnergyOverview } from '../dashboard/UsageCharts';
import UsageSummary from '../dashboard/UsageSummary';
import { useAuth } from '../hooks/useAuth';
import { useDashboardRecords } from '../hooks/useDashboardRecords';
import { formatLongDate } from '../utils/format';

export default function Dashboard() {
  const { signOut } = useAuth();
  const { status, records, loaded, message, refresh } = useDashboardRecords();

  // Cards, graphs and table all come from this one list of saved prediction records.
  const series = useMemo(() => monthlySeries(records), [records]);
  const totals = useMemo(() => summarize(series), [series]);

  const failed = status === 'error' || status === 'auth';
  const refreshing = status === 'loading';

  let body;
  if (!loaded && refreshing) {
    body = <LoadingState label="Loading dashboard" />;
  } else if (!loaded && failed) {
    // A failed load is never drawn as zeros: with nothing loaded yet, only the error is shown.
    body = (
      <div className="space-y-3">
        <Alert tone="error">{message}</Alert>
        <div className="flex gap-3">
          <SecondaryButton onClick={refresh}>Retry</SecondaryButton>
          {status === 'auth' && <SecondaryButton onClick={signOut}>Sign in again</SecondaryButton>}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-10">
        {failed && (
          <Alert tone="error">
            {message} Showing the last loaded records.{' '}
            <button onClick={refresh} className="underline">Retry</button>
          </Alert>
        )}
        <UsageSummary totals={totals} />
        <LatestPrediction
          status={failed ? status : 'ready'}
          item={records[0] ?? null}
          message={message}
          onRetry={refresh}
          onSignIn={signOut}
        />
        <EnergyOverview series={series} />
        <CreditsSavingsOverview series={series} />
        <HistoricalRecords records={records} />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Your solar energy performance at a glance."
        actions={
          <>
            <span className="text-xs text-helio-muted">{formatLongDate()}</span>
            <SecondaryButton onClick={refresh} disabled={refreshing}>
              {refreshing ? 'Refreshing' : 'Refresh'}
            </SecondaryButton>
          </>
        }
      />
      {body}
    </>
  );
}
