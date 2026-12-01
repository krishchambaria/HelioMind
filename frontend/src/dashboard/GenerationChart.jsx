import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import SectionCard from '../components/SectionCard';
import SectionBody from './SectionBody';
import { chartColors, tooltipStyle } from './chartTheme';

export default function GenerationChart({ section, onRetry }) {
  const items = section.data?.items ?? [];
  return (
    <SectionCard title="Predicted Generation vs Consumption (kWh)">
      <SectionBody section={section} isEmpty={items.length === 0} onRetry={onRetry}
        emptyTitle="No energy records" emptyDescription="Monthly generation and consumption will appear here.">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={items} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" stroke={chartColors.axis} fontSize={11} tickLine={false} />
              <YAxis stroke={chartColors.axis} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="generated_kwh" name="Generated (ML-predicted)" fill={chartColors.generated} radius={[4, 4, 0, 0]} />
              <Bar dataKey="consumed_kwh" name="Consumed" fill={chartColors.consumed} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionBody>
    </SectionCard>
  );
}
