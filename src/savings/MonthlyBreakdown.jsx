import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { formatINR } from '../utils/format';

const HEAD = ['Month', 'Cost without solar', 'Direct solar savings', 'Credit savings', 'Total savings', 'Est. grid cost'];

export default function MonthlyBreakdown({ monthly, onRetry }) {
  const rows = [...(monthly.data?.months ?? [])].reverse();
  return (
    <SectionCard title="Monthly Financial Breakdown (estimates)">
      <SectionBody section={monthly} isEmpty={rows.length === 0} onRetry={onRetry}
        emptyTitle="No Data Available" emptyDescription="Calculate a month to see its financial breakdown.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-helio-border font-mono text-[11px] uppercase tracking-wider text-helio-muted">
                {HEAD.map((h, i) => <th key={h} className={`px-3 py-2 font-medium ${i ? 'text-right' : ''}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.month} className="border-b border-helio-border/50 text-helio-text last:border-0">
                  <td className="whitespace-nowrap px-3 py-2.5">{m.label}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-helio-muted">{formatINR(m.cost_without_solar_inr)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-helio-emerald">{formatINR(m.direct_savings_inr)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-helio-amber">{formatINR(m.credit_savings_inr)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold text-helio-emerald">{formatINR(m.savings_inr)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-red-400">{formatINR(m.grid_cost_inr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBody>
    </SectionCard>
  );
}
