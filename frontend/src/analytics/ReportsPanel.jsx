import { Download, Printer } from 'lucide-react';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { formatLongDate } from '../utils/format';
import { buildCsv, downloadCsv, REPORT_COLUMNS } from './csv';

const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #report-print, #report-print * { visibility: visible !important; }
  *:has(#report-print) { overflow: visible !important; height: auto !important; position: static !important; }
  #report-print { position: absolute !important; left: 0; top: 0; width: 100%; padding: 0 !important; border: 0 !important; }
  #report-print, #report-print * { background: #fff !important; color: #111 !important; border-color: #ccc !important; box-shadow: none !important; }
  .no-print { display: none !important; }
  .print-only { display: block !important; }
  #report-print table { min-width: 0 !important; font-size: 10px; }
  #report-print tr { break-inside: avoid; }
  @page { margin: 12mm; }
}
.print-only { display: none; }
`;

const rangeText = (r) => (r.start || r.end ? `${r.start ?? 'start'} to ${r.end ?? 'latest'}` : 'All available months');

export default function ReportsPanel({ report, period, onPeriod, onRetry }) {
  // While a different period is loading, show the loading state instead of the previous period's rows.
  const stale = report.data && report.data.period !== period;
  const data = stale ? null : report.data;
  const section = stale ? { status: 'loading', data: null, message: '' } : report;
  const rows = (period === 'yearly' ? data?.yearly : data?.monthly) ?? [];
  const cols = REPORT_COLUMNS[period];
  const ready = rows.length > 0;

  const exportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`heliomind-${period}-report-${stamp}.csv`, buildCsv(period, rows, data.notes));
  };

  return (
    <SectionCard
      title="Performance Reports"
      className="print:border-0"
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Report period" className="flex overflow-hidden rounded-xl border border-helio-border">
            {['monthly', 'yearly'].map((p) => (
              <button key={p} role="tab" aria-selected={period === p} onClick={() => onPeriod(p)}
                className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${period === p ? 'bg-helio-amber text-helio-bg' : 'text-helio-muted hover:text-helio-text'}`}>
                {p}
              </button>
            ))}
          </div>
          <SecondaryButton onClick={exportCsv} disabled={!ready}><Download size={14} /> Export CSV</SecondaryButton>
          <SecondaryButton onClick={() => window.print()} disabled={!ready}><Printer size={14} /> Print</SecondaryButton>
        </div>
      }
    >
      <style>{PRINT_CSS}</style>
      <div id="report-print">
        <div className="print-only mb-3">
          <h1 style={{ fontSize: 18, fontWeight: 700 }}>HelioMind — {period === 'yearly' ? 'Yearly' : 'Monthly'} Performance Report</h1>
          <p style={{ fontSize: 11 }}>Range: {data ? rangeText(data) : '—'} · Generated {formatLongDate()}</p>
        </div>
        <SectionBody section={section} isEmpty={!ready} onRetry={onRetry}
          emptyTitle="No Data Available" emptyDescription="Reports are built from your calculated savings and credit ledger.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
                  {cols.map((c, i) => <th key={c.key} className={`px-3 py-2 font-medium ${i ? 'text-right' : ''}`}>{c.head}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.month ?? r.year} className="border-b border-helio-border/50 text-helio-text last:border-0">
                    {cols.map((c, i) => (
                      <td key={c.key} title={r[c.key] == null ? 'No Data Available' : undefined}
                        className={`whitespace-nowrap px-3 py-2.5 ${i ? 'text-right' : 'font-medium'} ${r[c.key] == null ? 'text-helio-muted' : ''}`}>
                        {c.show(r[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-4 space-y-1 text-xs text-helio-muted">
            {(data?.notes ?? []).map((n) => <li key={n}>• {n}</li>)}
            <li>• “—” means No Data Available for that month.</li>
          </ul>
        </SectionBody>
      </div>
    </SectionCard>
  );
}
