import { Activity, Coins, PiggyBank, Sun, Zap } from 'lucide-react';
import SectionCard from '../components/SectionCard';
import { formatDateTime, formatNumber } from '../utils/format';
import SectionBody from './SectionBody';

const types = {
  generation: { icon: Sun, tone: 'text-helio-amber bg-helio-amber/10', label: 'Generation' },
  consumption: { icon: Zap, tone: 'text-helio-cyan bg-helio-cyan/10', label: 'Consumption' },
  credit_earned: { icon: Coins, tone: 'text-helio-emerald bg-helio-emerald/10', label: 'Credits earned' },
  credit_used: { icon: Coins, tone: 'text-helio-cyan bg-helio-cyan/10', label: 'Credits used' },
  savings: { icon: PiggyBank, tone: 'text-helio-emerald bg-helio-emerald/10', label: 'Savings' },
};
const fallback = { icon: Activity, tone: 'text-helio-muted bg-helio-bg', label: 'Activity' };

export default function RecentActivity({ section, onRetry }) {
  const items = section.data?.items ?? [];
  return (
    <SectionCard title="Recent Activity">
      <SectionBody section={section} isEmpty={items.length === 0} onRetry={onRetry}
        emptyTitle="No recent activity" emptyDescription="Energy and credit updates will be listed here.">
        <ul className="divide-y divide-helio-border/60">
          {items.map((item) => {
            const t = types[item.type] ?? fallback;
            const Icon = t.icon;
            return (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <span className={`rounded-lg p-2 ${t.tone}`}><Icon size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-helio-text">{item.description}</p>
                  <p className="font-mono text-[11px] text-helio-muted">
                    {t.label} · {formatDateTime(item.timestamp)}
                  </p>
                </div>
                {item.value != null && (
                  <span className="whitespace-nowrap font-mono text-sm font-semibold text-helio-text">
                    {formatNumber(item.value)} {item.unit}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </SectionBody>
    </SectionCard>
  );
}
