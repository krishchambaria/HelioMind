import { useState } from 'react';
import { Banknote, Calendar, Coins, Zap } from 'lucide-react';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import SectionCard from '../components/SectionCard';
import TextField from '../components/TextField';
import { DEFAULT_TARIFF, MONTHS, yearOptions } from '../ml-prediction/constants';
import { formatNumber } from '../utils/format';
import { validateCreditForm } from './validate';

function SelectField({ label, error, children, ...props }) {
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</label>
      <div className={`flex items-center gap-2 rounded-xl border bg-helio-bg px-3 transition-colors focus-within:border-helio-cyan/60 ${error ? 'border-red-500/50' : 'border-helio-border'}`}>
        <Calendar size={16} className="shrink-0 text-helio-muted" />
        <select aria-label={label} aria-invalid={Boolean(error)}
          className="w-full bg-transparent py-2.5 text-sm text-helio-text focus:outline-none [&>option]:bg-helio-card" {...props}>
          {children}
        </select>
      </div>
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}

export default function ProcessCreditsForm({ onSubmit, processing, outcome, serverErrors = {} }) {
  const now = new Date();
  const [values, setValues] = useState({
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1),
    consumption_kwh: '',
    tariff_per_kwh: DEFAULT_TARIFF,
  });
  const [errors, setErrors] = useState({});

  const set = (key) => (e) => {
    const next = { ...values, [key]: e.target.value };
    setValues(next);
    if (errors[key]) setErrors((p) => ({ ...p, [key]: validateCreditForm(next)[key] }));
  };
  const submit = (e) => {
    e.preventDefault();
    const found = validateCreditForm(values);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(values);
  };
  const err = (k) => errors[k] || serverErrors[k];
  const s = outcome?.result?.settlement;

  return (
    <SectionCard title="Settle a Month">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Year" value={values.year} onChange={set('year')} error={err('year')}>
            {yearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
          </SelectField>
          <SelectField label="Month" value={values.month} onChange={set('month')} error={err('month')}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </SelectField>
        </div>
        <TextField label="Monthly usage (kWh)" icon={Zap} type="number" inputMode="decimal" min="0" step="any"
          placeholder="e.g. 400" value={values.consumption_kwh} onChange={set('consumption_kwh')}
          error={err('consumption_kwh')} />
        <TextField label="Electricity tariff (₹/kWh)" icon={Banknote} type="number" inputMode="decimal" min="0"
          step="any" value={values.tariff_per_kwh} onChange={set('tariff_per_kwh')} error={err('tariff_per_kwh')} />
        <PrimaryButton type="submit" disabled={processing} className="w-full">
          {processing ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-helio-bg/30 border-t-helio-bg" />
              Processing…
            </>
          ) : (
            <>
              <Coins size={16} /> Process credits
            </>
          )}
        </PrimaryButton>
        <p className="text-xs text-helio-muted">
          Generation comes from the ML model; credits are settled against your ledger balance. Each month can be settled once.
        </p>
        {outcome && <Alert tone={outcome.tone}>{outcome.message}</Alert>}
        {s && outcome.tone !== 'error' && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-helio-border bg-helio-bg p-3 text-xs">
            <dt className="text-helio-muted">Generation</dt><dd className="text-right text-helio-amber">{formatNumber(s.generation_kwh)} kWh</dd>
            <dt className="text-helio-muted">Usage</dt><dd className="text-right text-helio-cyan">{formatNumber(s.consumption_kwh)} kWh</dd>
            <dt className="text-helio-muted">Grid energy needed</dt><dd className="text-right text-helio-text">{formatNumber(s.grid_energy_kwh)} kWh</dd>
            <dt className="text-helio-muted">Balance after</dt><dd className="text-right text-helio-emerald">{formatNumber(s.credits_remaining)} credits</dd>
          </dl>
        )}
      </form>
    </SectionCard>
  );
}
