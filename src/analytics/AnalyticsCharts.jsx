import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';
import { formatINR, formatNumber } from '../utils/format';

const margin = { top: 8, right: 8, left: 4, bottom: 0 };
const empty = { emptyTitle: 'No Data Available', emptyDescription: 'Calculate savings for a month to populate this chart.' };
const legend = <Legend wrapperStyle={{ fontSize: 12, color: chartColors.axis }} />;
const kwhTip = (v, n) => [`${formatNumber(v)} kWh`, n];
const Axes = ({ x = 'label', y = formatNumber }) => (
  <>
    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
    <XAxis dataKey={x} stroke={chartColors.axis} fontSize={11} tickLine={false} minTickGap={16} />
    <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={y} width={56} />
  </>
);
const Chart = ({ title, section, isEmpty, onRetry, className, children, emptyDescription }) => (
  <SectionCard title={title} className={className}>
    <SectionBody section={section} isEmpty={isEmpty} onRetry={onRetry} {...empty}
      emptyDescription={emptyDescription ?? empty.emptyDescription}>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </SectionBody>
  </SectionCard>
);

export default function AnalyticsCharts({ monthly, yearly, onRetry }) {
  const all = monthly.data?.months ?? [];
  const records = all.filter((m) => m.has_savings_record);
  const credits = all.filter((m) => m.credits_balance != null);
  const years = (yearly.data?.years ?? []).filter((y) => y.months_count > 0).map((y) => ({ ...y, label: String(y.year) }));
  const common = { onRetry };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Chart title="Generation (ML-predicted) vs Consumption (kWh)" section={monthly} isEmpty={records.length === 0} {...common}>
        <BarChart data={records} margin={margin}>
          <Axes />
          <Tooltip {...tooltipStyle} formatter={kwhTip} />
          {legend}
          <Bar dataKey="generation_kwh" name="Generation (ML-predicted)" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
          <Bar dataKey="consumption_kwh" name="Consumption" fill={chartColors.consumed} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Chart>

      <Chart title="Monthly Savings Trend (₹, calculated)" section={monthly} isEmpty={records.length === 0} {...common}>
        <AreaChart data={records} margin={margin}>
          <defs>
            <linearGradient id="anSavings" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={chartColors.surplus} stopOpacity={0.35} />
              <stop offset="95%" stopColor={chartColors.surplus} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Axes y={(v) => `₹${formatNumber(v)}`} />
          <Tooltip {...tooltipStyle} formatter={(v) => [formatINR(v), 'Savings (calculated)']} />
          <Area type="monotone" dataKey="savings_inr" name="Savings" stroke={chartColors.surplus} strokeWidth={2} fill="url(#anSavings)" />
        </AreaChart>
      </Chart>

      <Chart title="Energy Credits History" section={monthly} isEmpty={credits.length === 0} {...common}
        emptyDescription="Credit ledger activity will be charted here.">
        <ComposedChart data={credits} margin={margin}>
          <Axes />
          <Tooltip {...tooltipStyle} formatter={(v, n) => [`${formatNumber(v)} credits`, n]} />
          {legend}
          <Bar dataKey="credits_earned" name="Earned" fill={chartColors.surplus} radius={[4, 4, 0, 0]} />
          <Bar dataKey="credits_used" name="Used" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
          <Line type="monotone" dataKey="credits_balance" name="Remaining balance" stroke={chartColors.consumed} strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </Chart>

      <Chart title="Surplus vs Deficit (kWh)" section={monthly} isEmpty={records.length === 0} {...common}>
        <BarChart data={records} margin={margin}>
          <Axes />
          <Tooltip {...tooltipStyle} formatter={kwhTip} />
          {legend}
          <Bar dataKey="surplus_kwh" name="Surplus" fill={chartColors.surplus} radius={[4, 4, 0, 0]} />
          <Bar dataKey="deficit_kwh" name="Deficit" fill={chartColors.deficit} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Chart>

      <Chart title="Yearly Energy Performance (kWh)" className="xl:col-span-2" section={yearly} isEmpty={years.length === 0} {...common}>
        <BarChart data={years} margin={margin}>
          <Axes />
          <Tooltip {...tooltipStyle} formatter={kwhTip} />
          {legend}
          <Bar dataKey="generation_kwh" name="Generation (ML-predicted)" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
          <Bar dataKey="consumption_kwh" name="Consumption" fill={chartColors.consumed} radius={[4, 4, 0, 0]} />
          <Bar dataKey="grid_energy_kwh" name="Grid energy" fill={chartColors.deficit} radius={[4, 4, 0, 0]} />
        </BarChart>
      </Chart>
    </div>
  );
}
