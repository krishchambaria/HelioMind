import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from '../dashboard/SectionBody';
import { chartColors, tooltipStyle } from '../dashboard/chartTheme';
import { stateMeta } from './statusMeta';

const TABS = { angles: 'Angles', movement: 'Movement', status: 'Status' };
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const stateTick = (v) => Object.values(stateMeta).find((s) => s.level === v)?.label ?? '';

export default function TrackerPerformance({ section, onRetry }) {
  const [tab, setTab] = useState('angles');
  const data = useMemo(
    () =>
      [...(section.data?.items ?? [])].reverse().map((i) => ({
        ...i,
        t: new Date(i.timestamp).getTime(),
        level: i.state ? stateMeta[i.state].level : null,
      })),
    [section.data],
  );
  const axisProps = {
    dataKey: 't', type: 'number', scale: 'time', domain: ['dataMin', 'dataMax'],
    tickFormatter: time, stroke: chartColors.axis, fontSize: 11, tickLine: false,
  };
  const common = { data, margin: { top: 8, right: 8, left: -12, bottom: 0 } };
  const tip = <Tooltip {...tooltipStyle} labelFormatter={(t) => new Date(t).toLocaleString()} />;
  const grid = <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />;
  const yAxis = <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />;

  return (
    <SectionCard
      title="Tracking Performance"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-helio-border p-0.5">
            {Object.entries(TABS).map(([key, label]) => (
              <button key={key} onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${tab === key ? 'bg-helio-amber/15 text-helio-amber' : 'text-helio-muted hover:text-helio-text'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <SectionBody section={section} isEmpty={data.length === 0} onRetry={onRetry}
        emptyTitle="No tracker history" emptyDescription="Angle and status history will appear once the tracker reports data.">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {tab === 'angles' ? (
              <LineChart {...common}>
                {grid}<XAxis {...axisProps} />{yAxis}{tip}<Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="azimuth" name="Azimuth (°)" stroke={chartColors.generated} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="elevation" name="Elevation (°)" stroke={chartColors.consumed} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            ) : tab === 'movement' ? (
              <BarChart {...common}>
                {grid}<XAxis {...axisProps} />{yAxis}{tip}<Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="movement_deg" name="Movement (°)" fill={chartColors.surplus} radius={[3, 3, 0, 0]} />
              </BarChart>
            ) : (
              <LineChart {...common}>
                {grid}<XAxis {...axisProps} />
                <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} width={64}
                  domain={[0, 3]} ticks={[0, 1, 2, 3]} tickFormatter={stateTick} />
                <Tooltip {...tooltipStyle} labelFormatter={(t) => new Date(t).toLocaleString()} formatter={(v) => [stateTick(v), 'Status']} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="stepAfter" dataKey="level" name="Operating status" stroke={chartColors.generated} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </SectionBody>
    </SectionCard>
  );
}
