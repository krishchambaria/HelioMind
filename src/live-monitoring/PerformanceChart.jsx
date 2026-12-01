import { useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';

const metrics = {
  voltage: { label: 'Voltage (V)', color: chartColors.generated },
  current: { label: 'Current (A)', color: chartColors.consumed },
  power: { label: 'Power (W)', color: chartColors.surplus },
};

const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function PerformanceChart({ section, onRetry }) {
  const [metric, setMetric] = useState('power');
  const data = useMemo(
    () =>
      [...(section.data?.items ?? [])]
        .reverse()
        .map((i) => ({ ...i, t: new Date(i.timestamp).getTime() })),
    [section.data],
  );
  const m = metrics[metric];

  return (
    <SectionCard
      title="Performance"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-helio-border p-0.5">
            {Object.entries(metrics).map(([key, v]) => (
              <button
                key={key}
                onClick={() => setMetric(key)}
                className={`rounded px-3 py-1 text-xs font-medium capitalize ${
                  metric === key ? 'bg-helio-bg text-helio-amber' : 'text-helio-muted hover:text-helio-text'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <SectionBody section={section} isEmpty={data.length === 0} onRetry={onRetry}
        emptyTitle="No Data Available" emptyDescription="Readings will be charted here once the hardware reports data.">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']}
                tickFormatter={time} stroke={chartColors.axis} fontSize={11} tickLine={false} />
              <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(t) => new Date(t).toLocaleString()} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey={metric} name={m.label} stroke={m.color} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </SectionBody>
    </SectionCard>
  );
}
