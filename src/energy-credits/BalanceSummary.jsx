import { ArrowDownLeft, ArrowUpRight, Coins, Leaf, Zap } from 'lucide-react';
import MetricCard from '../components/MetricCard';
import SectionCard from '../components/SectionCard';
import { formatNumber } from '../utils/format';

export default function BalanceSummary({ data }) {
  const earned = data?.total_earned ?? 0;
  const used = data?.total_used ?? 0;
  const usedPct = earned > 0 ? Math.min(100, (used / earned) * 100) : 0;
  const v = (key) => (data ? formatNumber(data[key]) : '—');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <SectionCard title="Credit Balance" className="border-helio-emerald/30">
        <p className="text-5xl font-bold text-helio-emerald">
          {v('balance')}
          <span className="ml-2 text-base font-normal text-helio-muted">credits</span>
        </p>
        <p className="mt-1 text-xs text-helio-muted">
          1 credit = {data ? formatNumber(1 / (data.credits_per_kwh || 1)) : '—'} kWh of surplus energy
        </p>
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between font-mono text-[11px] uppercase tracking-wider text-helio-muted">
            <span>Utilisation</span>
            <span>{usedPct.toFixed(0)}% of earned used</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-helio-bg">
            <div className="h-full rounded-full bg-helio-emerald transition-all" style={{ width: `${usedPct}%` }} />
          </div>
        </div>
        <p className="mt-4 text-xs text-helio-muted">
          Balance is the ledger total (earned − used) and can never go below zero.
        </p>
      </SectionCard>

      <div className="grid grid-cols-2 gap-4 lg:col-span-2 xl:grid-cols-3">
        <MetricCard label="Total earned" value={v('total_earned')} unit="pts" icon={ArrowUpRight} accent="emerald" />
        <MetricCard label="Total used" value={v('total_used')} unit="pts" icon={ArrowDownLeft} accent="amber" />
        <MetricCard label="Earned this month" value={v('earned_this_month')} unit="pts" icon={Coins} accent="emerald" />
        <MetricCard label="Used this month" value={v('used_this_month')} unit="pts" icon={Coins} accent="amber" />
        <MetricCard label="Surplus converted" value={v('surplus_kwh_converted')} unit="kWh" icon={Leaf} accent="cyan"
          hint="Surplus energy turned into credits" />
        <MetricCard label="Deficit covered" value={v('deficit_kwh_covered')} unit="kWh" icon={Zap} accent="cyan"
          hint="Deficit paid for with credits" />
      </div>
    </div>
  );
}
