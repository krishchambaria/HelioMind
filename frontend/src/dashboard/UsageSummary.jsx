import MetricCard from '../components/MetricCard';
import { formatNumber } from '../utils/format';
import { fmtRupee } from './records';

const basis = (months, qualifier) =>
  months === 0 ? 'No saved predictions yet' : `${qualifier}${months} saved ${months === 1 ? 'month' : 'months'}`;

// Four totals, all summed from the same saved prediction records the graphs and table use.
export default function UsageSummary({ totals }) {
  const t = totals;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total Energy Generated"
          value={formatNumber(t.generation.total)}
          unit="kWh"
          hint={t.generation.months === 0 ? 'No saved predictions yet' : `Model-predicted, not metered · ${t.generation.months} ${t.generation.months === 1 ? 'month' : 'months'}`}
          accent="text"
        />
        <MetricCard
          label="Total Energy Consumed"
          value={formatNumber(t.consumption.total)}
          unit="kWh"
          hint={basis(t.consumption.months, 'Entered usage · ')}
          accent="text"
        />
        <MetricCard
          label="Total Credits Used"
          value={formatNumber(t.credits.total)}
          unit="credits"
          hint={basis(t.credits.months, '')}
          accent="text"
        />
        <MetricCard
          label="Total Money Saved"
          value={fmtRupee(t.savings.total)}
          hint={t.savings.months === 0 ? 'No saved predictions yet' : `Estimated · ${t.savings.months} ${t.savings.months === 1 ? 'month' : 'months'}`}
          accent="accent"
        />
      </div>
      {t.upcomingMonths > 0 && (
        <p className="text-xs text-helio-muted">
          Totals include {t.upcomingMonths} upcoming target {t.upcomingMonths === 1 ? 'month' : 'months'} that
          {t.upcomingMonths === 1 ? ' has' : ' have'} a saved prediction.
        </p>
      )}
    </div>
  );
}
