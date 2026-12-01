import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';
import { formatINR, formatNumber } from '../utils/format';

const axisInr = (v) => `₹${formatNumber(v)}`;
const empty = { emptyTitle: 'No Data Available', emptyDescription: 'Calculate a month to chart your savings.' };
const margin = { top: 8, right: 8, left: 4, bottom: 0 };
const Axes = ({ y }) => (
  <>
    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
    <XAxis dataKey="label" stroke={chartColors.axis} fontSize={11} tickLine={false} minTickGap={16} />
    <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} tickFormatter={y} width={64} />
  </>
);

export default function SavingsCharts({ monthly, onRetry }) {
  const months = monthly.data?.months ?? [];
  const isEmpty = months.length === 0;
  const legend = <Legend wrapperStyle={{ fontSize: 12, color: chartColors.axis }} />;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <SectionCard title="Monthly Savings (₹, calculated)">
        <SectionBody section={monthly} isEmpty={isEmpty} onRetry={onRetry} {...empty}>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={margin}>
                <Axes y={axisInr} />
                <Tooltip {...tooltipStyle} formatter={(v, n) => [formatINR(v), n]} />
                {legend}
                <Bar dataKey="direct_savings_inr" name="Direct solar use" stackId="s" fill={chartColors.surplus} />
                <Bar dataKey="credit_savings_inr" name="Credits used" stackId="s" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionBody>
      </SectionCard>

      <SectionCard title="Cumulative Savings Trend (₹)">
        <SectionBody section={monthly} isEmpty={isEmpty} onRetry={onRetry} {...empty}>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={months} margin={margin}>
                <defs>
                  <linearGradient id="cumSavings" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColors.consumed} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={chartColors.consumed} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Axes y={axisInr} />
                <Tooltip {...tooltipStyle} formatter={(v) => [formatINR(v), 'Cumulative savings']} />
                <Area type="monotone" dataKey="cumulative_savings_inr" name="Cumulative savings"
                  stroke={chartColors.consumed} strokeWidth={2} fill="url(#cumSavings)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionBody>
      </SectionCard>

      <SectionCard title="Solar Generation vs Electricity Usage (kWh)" className="xl:col-span-2">
        <SectionBody section={monthly} isEmpty={isEmpty} onRetry={onRetry} {...empty}>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={margin}>
                <Axes y={formatNumber} />
                <Tooltip {...tooltipStyle} formatter={(v, n) => [`${formatNumber(v)} kWh`, n]} />
                {legend}
                <Bar dataKey="generation_kwh" name="Solar generation" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
                <Bar dataKey="consumption_kwh" name="Electricity usage" fill={chartColors.consumed} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionBody>
      </SectionCard>
    </div>
  );
}
