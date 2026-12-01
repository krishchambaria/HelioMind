import LoadingState from '../components/LoadingState';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { fmtCredits, fmtInr, fmtKwh, sourceLabel } from './usageFormat';

function Row({ label, value, note }) {
  const missing = value === 'Not recorded';
  return (
    <div className="min-w-0">
      <p className="font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</p>
      <p className={`mt-1 break-words text-xl font-semibold ${missing ? 'text-helio-muted' : 'text-helio-text'}`}>
        {value}
      </p>
      {note && <p className="mt-0.5 text-xs text-helio-muted">{note}</p>}
    </div>
  );
}

export default function CurrentMonthUsage({ section }) {
  const cm = section.data?.current_month;
  let body;
  if (section.status === 'loading' && !cm) body = <LoadingState label="Loading current month" />;
  else if (!cm) body = <p className="py-6 text-sm text-helio-muted">Current month usage is unavailable.</p>;
  else {
    body = (
      <>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <StatusBadge tone={cm.has_data ? 'emerald' : 'muted'}>
            {cm.has_data ? 'Usage recorded' : 'No usage recorded'}
          </StatusBadge>
          {cm.usage_source && <StatusBadge tone="muted">Source: {sourceLabel(cm.usage_source)}</StatusBadge>}
          <span className="text-xs text-helio-muted">
            Day {cm.days_elapsed} of {cm.days_in_month}
          </span>
        </div>
        {cm.message && <p className="mb-4 text-sm text-helio-muted">{cm.message}</p>}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <Row label="Energy consumed" value={fmtKwh(cm.consumption_kwh)} />
          <Row label="Energy generated" value={fmtKwh(cm.generation_kwh)} note="ML-predicted" />
          <Row label="Credits used" value={fmtCredits(cm.credits_used)} />
          <Row label="Savings" value={fmtInr(cm.savings_inr)} note="Estimated" />
        </div>
      </>
    );
  }
  return (
    <SectionCard title={cm ? `Current Month Usage: ${cm.label}` : 'Current Month Usage'}>{body}</SectionCard>
  );
}
