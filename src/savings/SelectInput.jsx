import { Calendar } from 'lucide-react';

export default function SelectInput({ label, error, compact = false, children, ...props }) {
  return (
    <div>
      <label className={`mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-helio-muted ${compact ? 'sr-only' : ''}`}>
        {label}
      </label>
      <div className={`flex items-center gap-2 rounded-xl border bg-helio-bg px-3 transition-colors focus-within:border-helio-cyan/60 ${error ? 'border-red-500/50' : 'border-helio-border'}`}>
        <Calendar size={16} className="shrink-0 text-helio-muted" />
        <select aria-label={label} aria-invalid={Boolean(error)}
          className={`w-full bg-transparent text-sm text-helio-text focus:outline-none disabled:opacity-50 [&>option]:bg-helio-card ${compact ? 'py-2' : 'py-2.5'}`} {...props}>
          {children}
        </select>
      </div>
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
}
