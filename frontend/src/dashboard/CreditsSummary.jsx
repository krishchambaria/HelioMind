import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { formatNumber } from '../utils/format';
import SectionBody from './SectionBody';

const Row = ({ label, value, tone }) => (
  <div className="flex items-center justify-between border-b border-helio-border/60 py-2.5 last:border-0">
    <span className="text-sm text-helio-muted">{label}</span>
    <span className={`font-mono text-sm font-semibold ${tone}`}>{value}</span>
  </div>
);

export default function CreditsSummary({ section, onRetry }) {
  const d = section.data;
  return (
    <SectionCard title="Energy Credits" actions={d?.status && <StatusBadge tone="emerald">{d.status}</StatusBadge>}>
      <SectionBody section={section} isEmpty={!d || d.status == null} onRetry={onRetry}
        emptyTitle="No Data Available" emptyDescription="Credit totals appear once a month has been settled on the Energy Credits page.">
        <Row label="Credits earned" value={`${formatNumber(d?.earned)} pts`} tone="text-helio-cyan" />
        <Row label="Credits used" value={`${formatNumber(d?.used)} pts`} tone="text-helio-cyan" />
        <Row label="Available credits" value={`${formatNumber(d?.available)} pts`} tone="text-helio-emerald" />
      </SectionBody>
    </SectionCard>
  );
}
