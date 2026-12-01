import { useEffect, useState } from 'react';
import EmptyState from '../components/EmptyState';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { fmtBalance, fmtCredits, fmtKwh, fmtPredictionDate, fmtRupee, MISSING, targetLabel } from './records';

const PAGE_SIZE = 10;

const HEAD = [
  'Prediction Date',
  'Target Month/Year',
  'Monthly Consumption (kWh)',
  'Predicted Generation (kWh)',
  'Energy Balance (kWh)',
  'Credits Used',
  'Estimated Savings (₹)',
];

const Cell = ({ children, className = '' }) => (
  <td className={`whitespace-nowrap px-3 py-2.5 tabular-nums ${className}`}>
    {children === MISSING ? <span className="text-helio-muted" title="Not recorded">{MISSING}</span> : children}
  </td>
);

// Every saved prediction, newest first, ten per page. Older records stay reachable with Previous / Next.
export default function HistoricalRecords({ records }) {
  const [page, setPage] = useState(0);
  const total = records.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const rows = records.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  // A newly saved prediction is the newest record: jump back to page 1 so it is visible.
  const newestId = records[0]?.id;
  useEffect(() => setPage(0), [newestId]);

  let body;
  if (total === 0) {
    body = (
      <EmptyState
        title="No predictions saved yet"
        description="Make a prediction and it will be saved here, with every earlier prediction kept."
      />
    );
  } else {
    body = (
      <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-helio-border text-[11px] font-semibold uppercase tracking-label text-helio-muted">
                {HEAD.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? `${current}-${i}`} className="border-b border-helio-border/50 text-helio-text last:border-0">
                  <Cell className="text-helio-muted">{fmtPredictionDate(r.created_at)}</Cell>
                  <Cell className="font-medium">{targetLabel(r)}</Cell>
                  <Cell>{fmtKwh(r.consumption_kwh)}</Cell>
                  <Cell>{fmtKwh(r.generation_kwh)}</Cell>
                  <Cell>{fmtBalance(r.balance_kwh)}</Cell>
                  <Cell>{fmtCredits(r.credits_used)}</Cell>
                  <Cell>{fmtRupee(r.savings_inr)}</Cell>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-helio-muted">
          <span>
            Showing {current * PAGE_SIZE + 1}–{current * PAGE_SIZE + rows.length} of {total} saved{' '}
            {total === 1 ? 'prediction' : 'predictions'}, newest first
          </span>
          {pageCount > 1 && (
            <div className="flex items-center gap-3">
              <SecondaryButton onClick={() => setPage(current - 1)} disabled={current === 0}>Previous</SecondaryButton>
              <span>Page {current + 1} of {pageCount}</span>
              <SecondaryButton onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1}>Next</SecondaryButton>
            </div>
          )}
        </div>
      </>
    );
  }
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold tracking-tight">Historical Records</h2>
      <SectionCard>{body}</SectionCard>
    </section>
  );
}
