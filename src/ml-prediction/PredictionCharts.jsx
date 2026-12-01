import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import SectionCard from '../components/SectionCard';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';
import { formatNumber } from '../utils/format';
import { MONTH_SHORT, MONTHS } from './constants';

const margin = { top: 8, right: 8, left: -12, bottom: 0 };
const axes = (
  <>
    <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
    <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
  </>
);

export default function PredictionCharts({ result }) {
  const compare = [
    { name: 'Generation', value: result.generation_kwh, fill: chartColors.generated },
    { name: 'Consumption', value: result.consumption_kwh, fill: chartColors.consumed },
  ];
  const trend = result.monthly_trend.map((p) => ({ ...p, label: MONTH_SHORT[p.month - 1] }));

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title={`Generation vs Consumption: ${MONTHS[result.month - 1]} (kWh)`}>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compare} margin={margin}>
                {axes}
                <XAxis dataKey="name" stroke={chartColors.axis} fontSize={11} tickLine={false} />
                <Tooltip {...tooltipStyle} formatter={(v) => [`${formatNumber(v)} kWh`]} />
                <Bar dataKey="value" radius={[2, 2, 0, 0]} maxBarSize={72} isAnimationActive={false}>
                  {compare.map((d) => <Cell key={d.name} fill={d.fill} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title={`Surplus / Deficit: ${result.year} (kWh)`}>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={margin}>
                {axes}
                <XAxis dataKey="label" stroke={chartColors.axis} fontSize={11} tickLine={false} />
                <Tooltip {...tooltipStyle} formatter={(v) => [`${formatNumber(v)} kWh`, 'Balance']} />
                <ReferenceLine y={0} stroke={chartColors.axis} />
                <Bar dataKey="balance_kwh" name="Balance" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                  {trend.map((d) => (
                    <Cell key={d.month} fill={d.balance_kwh >= 0 ? chartColors.surplus : chartColors.deficit}
                      fillOpacity={d.month === result.month ? 1 : 0.45} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-helio-muted">
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-helio-emerald" />Surplus</span>
            <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400" />Deficit</span>
            <span>Assumes your entered usage in every month. Selected month is highlighted.</span>
          </div>
        </SectionCard>
      </div>

      <SectionCard title={`Monthly Prediction Trend: ${result.year} (kWh)`}>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={margin}>
              {axes}
              <XAxis dataKey="label" stroke={chartColors.axis} fontSize={11} tickLine={false} />
              <Tooltip {...tooltipStyle} formatter={(v) => [`${formatNumber(v)} kWh`]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine y={result.consumption_kwh} stroke={chartColors.consumed} strokeDasharray="4 4"
                label={{ value: 'Entered usage', fill: chartColors.axis, fontSize: 11, position: 'insideTopRight' }} />
              <Line type="monotone" dataKey="generation_kwh" name="Predicted generation" stroke={chartColors.generated}
                strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>
    </>
  );
}
