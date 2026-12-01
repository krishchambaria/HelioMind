import { useState } from 'react';
import { Banknote, Calculator, Zap } from 'lucide-react';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import SectionCard from '../components/SectionCard';
import TextField from '../components/TextField';
import { validateCreditForm } from '../energy-credits/validate';
import { DEFAULT_TARIFF, MONTHS, yearOptions } from '../ml-prediction/constants';
import { formatINR, formatNumber } from '../utils/format';
import SelectInput from './SelectInput';

export default function CalculateSavingsForm({ onSubmit, calculating, outcome, serverErrors = {} }) {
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
  const r = outcome?.result?.record;

  return (
    <SectionCard title="Calculate Savings">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <SelectInput label="Year" value={values.year} onChange={set('year')} error={err('year')}>
            {yearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
          </SelectInput>
          <SelectInput label="Month" value={values.month} onChange={set('month')} error={err('month')}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </SelectInput>
        </div>
        <TextField label="Monthly usage (kWh)" icon={Zap} type="number" inputMode="decimal" min="0" step="any"
          placeholder="e.g. 400" value={values.consumption_kwh} onChange={set('consumption_kwh')}
          error={err('consumption_kwh')} />
        <TextField label="Electricity tariff (₹/kWh)" icon={Banknote} type="number" inputMode="decimal" min="0"
          step="any" value={values.tariff_per_kwh} onChange={set('tariff_per_kwh')} error={err('tariff_per_kwh')} />
        <PrimaryButton type="submit" disabled={calculating} className="w-full">
          {calculating ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-helio-bg/30 border-t-helio-bg" />
              Calculating…
            </>
          ) : (
            <>
              <Calculator size={16} /> Calculate savings
            </>
          )}
        </PrimaryButton>
        <p className="text-xs text-helio-muted">
          Uses ML generation and your credit ledger. Months that earn or use credits must be processed in Energy Credits
          first. Each month is calculated once.
        </p>
        {outcome && <Alert tone={outcome.tone}>{outcome.message}</Alert>}
        {r && outcome.tone !== 'error' && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-helio-border bg-helio-bg p-3 text-xs">
            <dt className="text-helio-muted">Estimated savings</dt><dd className="text-right text-helio-emerald">{formatINR(r.savings_inr)}</dd>
            <dt className="text-helio-muted">From credits</dt><dd className="text-right text-helio-amber">{formatINR(r.credit_savings_inr)}</dd>
            <dt className="text-helio-muted">Grid energy needed</dt><dd className="text-right text-helio-text">{formatNumber(r.grid_energy_kwh)} kWh</dd>
          </dl>
        )}
      </form>
    </SectionCard>
  );
}
