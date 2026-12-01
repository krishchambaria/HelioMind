import { useState } from 'react';
import PrimaryButton from '../components/PrimaryButton';
import SectionCard from '../components/SectionCard';
import TextField from '../components/TextField';
import { validatePredictionForm } from '../utils/validators';
import { DEFAULT_TARIFF, MONTHS, yearOptions } from './constants';

function SelectField({ label, error, children, ...props }) {
  return (
    <div>
      <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</label>
      <div
        className={`flex items-center gap-2 rounded-md border bg-helio-bg px-3 focus-within:border-helio-cyan ${
          error ? 'border-red-400/60' : 'border-helio-border'
        }`}
      >
        <select
          aria-label={label}
          aria-invalid={Boolean(error)}
          className="w-full bg-transparent py-2.5 text-sm text-helio-text focus:outline-none [&>option]:bg-helio-card"
          {...props}
        >
          {children}
        </select>
      </div>
      {error && <p className="mt-1 text-xs text-red-300">{error}</p>}
    </div>
  );
}

export default function PredictionForm({ onSubmit, predicting, serverErrors = {} }) {
  const now = new Date();
  const [values, setValues] = useState({
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1),
    consumption_kwh: '',
    existing_credits: '0',
    tariff_per_kwh: DEFAULT_TARIFF,
  });
  const [errors, setErrors] = useState({});

  const set = (key) => (e) => {
    const next = { ...values, [key]: e.target.value };
    setValues(next);
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: validatePredictionForm(next)[key] }));
  };

  const submit = (e) => {
    e.preventDefault();
    const found = validatePredictionForm(values);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(values);
  };

  const err = (k) => errors[k] || serverErrors[k];

  return (
    <SectionCard title="Prediction Inputs">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <SelectField label="Year" value={values.year} onChange={set('year')} error={err('year')}>
            {yearOptions().map((y) => <option key={y} value={y}>{y}</option>)}
          </SelectField>
          <SelectField label="Month" value={values.month} onChange={set('month')} error={err('month')}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </SelectField>
        </div>
        <TextField label="Monthly usage (kWh)" type="number" inputMode="decimal" min="0" step="any"
          placeholder="e.g. 400" value={values.consumption_kwh} onChange={set('consumption_kwh')}
          error={err('consumption_kwh')} />
        <TextField label="Existing credits (pts)" type="number" inputMode="decimal" min="0" step="any"
          placeholder="0" value={values.existing_credits} onChange={set('existing_credits')}
          error={err('existing_credits')} />
        <TextField label="Electricity tariff (₹/kWh)" type="number" inputMode="decimal" min="0" step="any"
          placeholder="8" value={values.tariff_per_kwh} onChange={set('tariff_per_kwh')}
          error={err('tariff_per_kwh')} />
        <PrimaryButton type="submit" disabled={predicting} className="w-full">
          {predicting ? 'Predicting…' : 'Predict'}
        </PrimaryButton>
        <p className="text-xs text-helio-muted">1 credit = 1 kWh of surplus energy. Tariff defaults to ₹{DEFAULT_TARIFF}/kWh. Enter yours for accurate savings.</p>
      </form>
    </SectionCard>
  );
}
