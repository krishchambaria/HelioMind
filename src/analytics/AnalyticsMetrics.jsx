import { ArrowDownLeft, ArrowUpRight, Coins, Gauge, Plug, PiggyBank, Radio, Sun, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import MetricCard from '../components/MetricCard';
import { formatINR, formatNumber } from '../utils/format';

const NO_DATA = <span className="text-base font-semibold">No Data Available</span>;
const has = (v) => v !== null && v !== undefined;
const kwh = (v) => (has(v) ? formatNumber(v) : NO_DATA);
const unit = (v, u) => (has(v) ? u : undefined);

export default function AnalyticsMetrics({ data }) {
  const d = data ?? {};
  const range = d.first_period ? (d.first_period === d.last_period ? d.first_period : `${d.first_period} – ${d.last_period}`) : null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <MetricCard label="Solar Generation" value={kwh(d.generation_kwh)} unit={unit(d.generation_kwh, 'kWh')} icon={Sun}
        accent="amber" hint={range ? `ML-predicted · ${range}` : 'ML-predicted'} />
      <MetricCard label="Electricity Consumption" value={kwh(d.consumption_kwh)} unit={unit(d.consumption_kwh, 'kWh')}
        icon={Zap} accent="cyan" hint="Entered usage" />
      <MetricCard label="Surplus" value={kwh(d.surplus_kwh)} unit={unit(d.surplus_kwh, 'kWh')} icon={TrendingUp}
        accent="emerald" hint="Months where generation > usage" />
      <MetricCard label="Deficit" value={kwh(d.deficit_kwh)} unit={unit(d.deficit_kwh, 'kWh')} icon={TrendingDown}
        accent="red" hint="Months where usage > generation" />
      <MetricCard label="Grid Energy" value={kwh(d.grid_energy_kwh)} unit={unit(d.grid_energy_kwh, 'kWh')} icon={Plug}
        accent="red" hint={has(d.energy_covered_pct) ? `${formatNumber(d.energy_covered_pct)}% of demand covered by solar + credits` : 'Bought from the grid'} />
      <MetricCard label="Savings" value={has(d.savings_inr) ? formatINR(d.savings_inr) : NO_DATA} icon={PiggyBank}
        accent="emerald" hint="Calculated estimate · not verified" />
      <MetricCard label="Credits Earned" value={kwh(d.credits_earned)} unit={unit(d.credits_earned, 'pts')} icon={ArrowUpRight}
        accent="emerald" />
      <MetricCard label="Credits Used" value={kwh(d.credits_used)} unit={unit(d.credits_used, 'pts')} icon={ArrowDownLeft}
        accent="amber" />
      <MetricCard label="Credits Remaining" value={kwh(d.credits_remaining)} unit={unit(d.credits_remaining, 'pts')} icon={Coins}
        accent="cyan" hint="Current ledger balance" />
      <MetricCard label="Measured Generation" value={has(d.measured_generation_kwh) ? kwh(d.measured_generation_kwh) : NO_DATA}
        icon={d.measured_generation_kwh == null ? Radio : Gauge} accent="amber"
        hint="Sensor energy totals are not aggregated; generation above is ML-predicted" />
    </div>
  );
}
