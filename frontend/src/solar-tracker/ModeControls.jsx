import { useEffect, useState } from 'react';
import { Loader2, RotateCcw, Send } from 'lucide-react';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { formatNumber } from '../utils/format';
import { modeLabel } from './statusMeta';

const RANGES = { azimuth: [0, 360], elevation: [0, 90] };

const validate = (key, raw) => {
  if (raw === '') return 'Required';
  const n = Number(raw);
  const [min, max] = RANGES[key];
  return Number.isNaN(n) || n < min || n > max ? `Enter ${min}–${max}°` : '';
};

const Angle = ({ label, value }) => (
  <div>
    <p className="font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</p>
    <p className="font-mono text-sm text-helio-text">
      {value?.azimuth != null ? `Az ${formatNumber(value.azimuth)}° · El ${formatNumber(value.elevation)}°` : '—'}
    </p>
  </div>
);

export default function ModeControls({ status, position, commands }) {
  const { pending, result, changeMode, applyPosition } = commands;
  const [form, setForm] = useState({ azimuth: '', elevation: '' });
  const [touched, setTouched] = useState(false);

  const actual = position?.actual;
  const enabled = Boolean(status?.control_available);
  const manual = status?.mode === 'manual';

  // Prefill once from the last known position.
  useEffect(() => {
    if (!touched && actual?.azimuth != null) {
      setForm({ azimuth: String(Math.round(actual.azimuth)), elevation: String(Math.round(actual.elevation)) });
    }
  }, [actual?.azimuth, actual?.elevation, touched]);

  const errors = { azimuth: validate('azimuth', form.azimuth), elevation: validate('elevation', form.elevation) };
  const invalid = Boolean(errors.azimuth || errors.elevation);
  const set = (key) => (e) => {
    setTouched(true);
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const field = (key, label, max) => (
    <label className="block">
      <span className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label} (0–{max}°)</span>
      <input type="number" min="0" max={max} step="0.1" value={form[key]} onChange={set(key)}
        disabled={!enabled || !manual}
        className="w-full rounded-xl border border-helio-border bg-helio-bg px-3 py-2 text-sm text-helio-text focus:border-helio-cyan/60 focus:outline-none disabled:opacity-50" />
      {touched && errors[key] && <span className="mt-1 block text-xs text-red-400">{errors[key]}</span>}
    </label>
  );

  return (
    <SectionCard title="Tracking Mode">
      {!enabled && (
        <div className="mb-4">
          <Alert tone="info">Hardware control is not configured, so mode and position controls are disabled.</Alert>
        </div>
      )}

      <div className="flex rounded-xl border border-helio-border p-0.5">
        {Object.entries(modeLabel).map(([key, label]) => (
          <button key={key} disabled={!enabled || pending || status?.mode === key} onClick={() => changeMode(key)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed ${
              status?.mode === key ? 'bg-helio-amber/15 text-helio-amber' : 'text-helio-muted hover:text-helio-text disabled:opacity-50'
            }`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-helio-border/60 bg-helio-bg/50 p-3">
        <Angle label="Requested" value={position?.requested} />
        <Angle label="Confirmed actual" value={actual} />
      </div>
      {status?.mode === 'automatic' && (
        <p className="mt-3 text-xs text-helio-muted">
          Automatic mode: {status.state ? `status ${status.state}` : 'status unknown'}.
          {position?.target?.azimuth != null && ` Target ${formatNumber(position.target.azimuth)}° az / ${formatNumber(position.target.elevation)}° el.`}
        </p>
      )}

      {manual && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {field('azimuth', 'Azimuth', 360)}
            {field('elevation', 'Elevation', 90)}
          </div>
          <div className="flex gap-2">
            <PrimaryButton className="flex-1" disabled={!enabled || pending || invalid}
              onClick={() => applyPosition(Number(form.azimuth), Number(form.elevation))}>
              {pending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Apply Position
            </PrimaryButton>
            <SecondaryButton disabled={pending} onClick={() => { setTouched(false); }} title="Reset the fields to the current position">
              <RotateCcw size={14} /> Reset
            </SecondaryButton>
          </div>
        </div>
      )}
      {result && <div className="mt-4"><Alert tone={result.tone}>{result.message}</Alert></div>}
    </SectionCard>
  );
}
