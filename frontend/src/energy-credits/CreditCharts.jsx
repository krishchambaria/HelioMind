import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { LineChart as LineIcon } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';

const shortDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
};

export default function CreditCharts({ monthly, onRetry }) {
  const months = monthly.data?.months ?? [];
  const series = monthly.data?.balance_series ?? [];
  const hasActivity = months.some((m) => m.earned > 0 || m.used > 0);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <SectionCard title="Credits Earned vs Used (Monthly)">
        <SectionBody section={monthly} isEmpty={!hasActivity} onRetry={onRetry}
          emptyTitle="No credit activity yet" emptyDescription="Process a month to start earning or using credits.">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke={chartColors.axis} fontSize={11} tickLine={false} />
                <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip {...tooltipStyle} formatter={(v, n) => [`${v} credits`, n]} />
                <Legend wrapperStyle={{ fontSize: 12, color: chartColors.axis }} />
                <Bar dataKey="earned" name="Earned" fill={chartColors.surplus} radius={[4, 4, 0, 0]} />
                <Bar dataKey="used" name="Used" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionBody>
      </SectionCard>

      <SectionCard title="Credit Balance History">
        {monthly.status === 'ready' && series.length === 0 ? (
          <EmptyState icon={LineIcon} title="No balance history" description="Your running balance will be charted here." />
        ) : (
          <SectionBody section={monthly} isEmpty={false} onRetry={onRetry}>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} stroke={chartColors.axis} fontSize={11}
                    tickLine={false} minTickGap={24} />
                  <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltipStyle} labelFormatter={shortDate}
                    formatter={(v) => [`${v} credits`, 'Balance']} />
                  <Line type="stepAfter" dataKey="balance" name="Balance" stroke={chartColors.consumed}
                    strokeWidth={2} dot={{ r: 3, fill: chartColors.consumed }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionBody>
        )}
      </SectionCard>
    </div>
  );
}
