import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from './SectionBody';
import { chartColors, tooltipStyle } from './chartTheme';

export default function BalanceChart({ section, onRetry }) {
  const items = section.data?.items ?? [];
  return (
    <SectionCard title="Monthly Energy Balance (kWh)">
      <SectionBody section={section} isEmpty={items.length === 0} onRetry={onRetry}
        emptyTitle="No balance data" emptyDescription="Surplus and deficit by month will appear here.">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={items} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" stroke={chartColors.axis} fontSize={11} tickLine={false} />
              <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} formatter={(v) => [`${v} kWh`, 'Balance']} />
              <ReferenceLine y={0} stroke={chartColors.axis} />
              <Bar dataKey="balance_kwh" name="Balance" radius={[4, 4, 0, 0]}>
                {items.map((d) => (
                  <Cell key={d.month} fill={d.balance_kwh >= 0 ? chartColors.surplus : chartColors.deficit} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex gap-4 text-xs text-helio-muted">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-helio-emerald" />Surplus</span>
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400" />Deficit</span>
        </div>
      </SectionBody>
    </SectionCard>
  );
}
