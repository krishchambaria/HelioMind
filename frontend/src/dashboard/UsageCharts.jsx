import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import EmptyState from '../components/EmptyState';
import SectionCard from '../components/SectionCard';
import { formatNumber } from '../utils/format';
import { chartColors, tooltipStyle } from './chartTheme';
import { fmtPredictionDate, fmtRupee } from './records';

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

// Each chart plots one field of the monthly series (grouped by target month/year, oldest to newest).
// null = not recorded (a gap, never a zero); a recorded 0 stays 0 and is labelled "0".
const CHARTS = {
  consumption: {
    field: 'consumption', title: 'Monthly Energy Consumption (kWh)', name: 'Consumption', color: chartColors.consumed,
    full: (v) => `${formatNumber(v)} kWh`, short: (v) => compact.format(v),
  },
  generation: {
    field: 'generation', title: 'Monthly Predicted Energy Generation (kWh)', name: 'Predicted generation', color: chartColors.generated,
    full: (v) => `${formatNumber(v)} kWh`, short: (v) => compact.format(v),
  },
  credits: {
    field: 'credits', title: 'Monthly Credits Used', name: 'Credits used', color: chartColors.consumed,
    full: (v) => `${formatNumber(v)} credits`, short: (v) => compact.format(v),
  },
  savings: {
    field: 'savings', title: 'Monthly Estimated Savings (₹)', name: 'Estimated savings', color: chartColors.generated,
    full: (v) => fmtRupee(v), short: (v) => `₹${compact.format(v)}`,
  },
};

const MIN_BAND = 56; // px per month, so labels stay readable and a long history scrolls instead of squashing

function ChartTooltip({ active, payload, chart, nowKey }) {
  const row = active ? payload?.[0]?.payload : null;
  if (!row) return null;
  const value = row[chart.field];
  return (
    <div style={tooltipStyle.contentStyle} className="px-3 py-2">
      <p style={tooltipStyle.labelStyle}>{row.fullLabel}{row.key > nowKey ? ' (upcoming target month)' : ''}</p>
      <p className="mt-1 font-semibold">{chart.name}: {value === null ? 'Not recorded' : chart.full(value)}</p>
      <p style={tooltipStyle.labelStyle} className="mt-1">Predicted on {fmtPredictionDate(row.predictedAt)}</p>
      {row.predictionCount > 1 && (
        <p style={tooltipStyle.labelStyle}>Latest of {row.predictionCount} predictions for this month</p>
      )}
    </div>
  );
}

function MonthlyChart({ chart, series, nowKey }) {
  const recorded = series.filter((m) => m[chart.field] !== null).length;
  const gaps = series.length - recorded;

  let body;
  if (series.length === 0) {
    body = <EmptyState title="No predictions saved yet" description="Save a prediction and its monthly values will be charted here." />;
  } else if (recorded === 0) {
    body = <EmptyState title="No values recorded" description="The saved predictions do not include this value." />;
  } else {
    body = (
      <>
        <div className="overflow-x-auto">
          <div className="h-64" style={{ minWidth: `${series.length * MIN_BAND}px` }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 20, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke={chartColors.axis} fontSize={11} tickLine={false} interval={0} />
                <YAxis
                  stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} width={52}
                  domain={[0, (max) => (max > 0 ? max : 1)]}
                  tickFormatter={(v) => chart.short(v)}
                />
                <Tooltip cursor={tooltipStyle.cursor} content={<ChartTooltip chart={chart} nowKey={nowKey} />} />
                <Bar dataKey={chart.field} name={chart.name} fill={chart.color} radius={[2, 2, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                  <LabelList
                    dataKey={chart.field} position="top" fontSize={10} fill={chartColors.axis}
                    formatter={(v) => (v === null || v === undefined ? '' : chart.short(v))}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        {gaps > 0 && (
          <p className="mt-2 text-xs text-helio-muted">
            {gaps} of {series.length} months have no value recorded and are shown as gaps, not zero.
          </p>
        )}
      </>
    );
  }
  return <SectionCard title={chart.title}>{body}</SectionCard>;
}

function Group({ title, charts, series }) {
  const now = new Date();
  const nowKey = now.getFullYear() * 12 + now.getMonth();
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {charts.map((c) => <MonthlyChart key={c.field} chart={c} series={series} nowKey={nowKey} />)}
      </div>
    </section>
  );
}

export const EnergyOverview = ({ series }) => (
  <Group title="Energy Overview" charts={[CHARTS.consumption, CHARTS.generation]} series={series} />
);

export const CreditsSavingsOverview = ({ series }) => (
  <Group title="Credits and Savings Overview" charts={[CHARTS.credits, CHARTS.savings]} series={series} />
);
