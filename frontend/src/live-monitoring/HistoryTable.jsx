import Alert from '../components/Alert';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { PAGE_SIZE } from '../hooks/useMonitoringHistory';
import { formatDateTime, formatNumber } from '../utils/format';

const dateInput =
  'rounded-md border border-helio-border bg-helio-bg px-3 py-1.5 text-xs text-helio-text focus:border-helio-cyan focus:outline-none [color-scheme:dark]';

export default function HistoryTable({ history }) {
  const { section, filters, updateFilters, page, setPage, invalidRange, refresh } = history;
  const d = section.data;
  const items = d?.items ?? [];
  const total = d?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <SectionCard
      title="Historical Readings"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label="From date" className={dateInput} value={filters.from}
            onChange={(e) => updateFilters({ from: e.target.value })} />
          <span className="text-xs text-helio-muted">to</span>
          <input type="date" aria-label="To date" className={dateInput} value={filters.to}
            onChange={(e) => updateFilters({ to: e.target.value })} />
          {(filters.from || filters.to) && (
            <SecondaryButton className="!px-3 !py-1.5 text-xs" onClick={() => updateFilters({ from: '', to: '' })}>
              Clear
            </SecondaryButton>
          )}
        </div>
      }
    >
      {invalidRange && <Alert tone="error">The start date must not be after the end date.</Alert>}
      {!invalidRange && (
        <SectionBody section={section} isEmpty={items.length === 0} onRetry={refresh}
          emptyTitle="No Data Available" emptyDescription="No sensor readings exist for this period.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
                  <th className="py-2 pr-4 font-medium">Timestamp</th>
                  <th className="py-2 pr-4 font-medium">Voltage (V)</th>
                  <th className="py-2 pr-4 font-medium">Current (A)</th>
                  <th className="py-2 pr-4 font-medium">Power (W)</th>
                  <th className="py-2 font-medium">Energy (kWh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-helio-border/60 font-mono">
                {items.map((r) => (
                  <tr key={r.timestamp}>
                    <td className="whitespace-nowrap py-2 pr-4 text-helio-muted">
                      {formatDateTime(r.timestamp)}
                    </td>
                    <td className="py-2 pr-4 text-helio-amber">{formatNumber(r.voltage)}</td>
                    <td className="py-2 pr-4 text-helio-cyan">{formatNumber(r.current, 3)}</td>
                    <td className="py-2 pr-4 text-helio-emerald">{formatNumber(r.power, 3)}</td>
                    <td className="py-2 text-helio-emerald">{formatNumber(r.energy_kwh, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-helio-muted">
            <span>{total} readings · latest first</span>
            <div className="flex items-center gap-2">
              <SecondaryButton className="!px-3 !py-1 text-xs" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Previous page">
                Previous
              </SecondaryButton>
              <span className="font-mono">{page + 1} / {pages}</span>
              <SecondaryButton className="!px-3 !py-1 text-xs" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
                Next
              </SecondaryButton>
            </div>
          </div>
        </SectionBody>
      )}
    </SectionCard>
  );
}
