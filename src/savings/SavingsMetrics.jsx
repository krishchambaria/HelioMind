import { Coins, Plug, PiggyBank, Receipt, TrendingUp, Wallet, Zap, ZapOff } from 'lucide-react';
import MetricCard from '../components/MetricCard';
import { formatINR, formatNumber } from '../utils/format';

const NO_DATA = <span className="text-base font-semibold">No Data Available</span>;
const has = (v) => v !== null && v !== undefined;
const money = (v) => (has(v) ? formatINR(v) : NO_DATA);
const kwh = (v) => (has(v) ? formatNumber(v) : NO_DATA);
const unit = (v, u) => (has(v) ? u : undefined);

export default function SavingsMetrics({ data }) {
  const d = data ?? {};
  const scope = d.scope_year ? `in ${d.scope_year}` : 'all calculated months';
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Total Savings" value={money(d.total_savings)} icon={PiggyBank} accent="emerald"
        hint={has(d.total_savings) ? `Estimated, ${scope}` : 'No months calculated yet'} />
      <MetricCard label="This Month's Savings" value={money(d.this_month_savings)} icon={Wallet} accent="amber"
        hint={has(d.this_month_savings) ? d.current_month_label : `Nothing calculated for ${d.current_month_label ?? 'this month'}`} />
      <MetricCard label="Cumulative Savings" value={money(d.cumulative_savings)} icon={TrendingUp} accent="cyan"
        hint="Running total, all calculated months" />
      <MetricCard label="Savings from Credits" value={money(d.credit_savings)} icon={Coins} accent="amber"
        hint={has(d.credits_used) ? `${formatNumber(d.credits_used)} credits used` : undefined} />
      <MetricCard label="Grid Energy Avoided" value={kwh(d.grid_energy_avoided_kwh)} unit={unit(d.grid_energy_avoided_kwh, 'kWh')}
        icon={Zap} accent="emerald" hint="Direct solar use + credits used" />
      <MetricCard label="Remaining Grid Need" value={kwh(d.remaining_grid_kwh)} unit={unit(d.remaining_grid_kwh, 'kWh')}
        icon={Plug} accent="red" hint="Still bought from the grid" />
      <MetricCard label="Est. Grid Cost" value={money(d.estimated_grid_cost)} icon={Receipt} accent="red"
        hint="Remaining grid energy × tariff (estimate)" />
      <MetricCard label="Cost Without Solar" value={money(d.cost_without_solar)} icon={ZapOff} accent="cyan"
        hint="Consumption × tariff (estimate)" />
    </div>
  );
}
