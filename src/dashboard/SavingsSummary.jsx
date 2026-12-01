import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { formatINR, formatNumber } from '../utils/format';
import SectionBody from './SectionBody';

const Row = ({ label, value, tone }) => (
  <div className="flex items-center justify-between border-b border-helio-border/60 py-2.5 last:border-0">
    <span className="text-sm text-helio-muted">{label}</span>
    <span className={`font-mono text-sm font-semibold ${tone}`}>{value}</span>
  </div>
);

export default function SavingsSummary({ section, onRetry }) {
  const d = section.data;
  return (
    <SectionCard
      title="Savings"
      actions={
        d?.tariff != null && <StatusBadge tone="muted">₹{formatNumber(d.tariff)}/kWh</StatusBadge>
      }
    >
      <SectionBody section={section} isEmpty={!d || d.total == null} onRetry={onRetry}
        emptyTitle="No Data Available" emptyDescription="Calculate a month in Savings to see your estimated savings here.">
        <Row label="Total savings" value={formatINR(d?.total)} tone="text-helio-emerald" />
        <Row label="This month" value={formatINR(d?.current_month)} tone="text-helio-emerald" />
        <Row label="Covered by credits" value={`${formatNumber(d?.covered_by_credits_kwh)} kWh`} tone="text-helio-cyan" />
        <Row label="Remaining grid requirement" value={`${formatNumber(d?.remaining_grid_kwh)} kWh`} tone="text-helio-amber" />
      </SectionBody>
    </SectionCard>
  );
}
