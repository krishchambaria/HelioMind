import { useEffect, useRef } from 'react';
import gsap from 'gsap';

const accents = {
  amber: 'text-helio-accent',
  accent: 'text-helio-accent',
  cyan: 'text-helio-secondary',
  secondary: 'text-helio-secondary',
  emerald: 'text-helio-positive',
  positive: 'text-helio-positive',
  red: 'text-helio-negative',
  text: 'text-helio-text',
};

function AnimatedMetric({ value }) {
  const nodeRef = useRef(null);
  const raw = typeof value === 'number' ? String(value) : String(value ?? 'N/A');
  const numeric = Number(raw.replace(/,/g, ''));
  const isNumeric = raw.trim() !== '' && Number.isFinite(numeric);
  const decimals = isNumeric && raw.includes('.') ? Math.min(raw.split('.')[1].length, 3) : 0;

  useEffect(() => {
    if (!nodeRef.current) return undefined;
    if (!isNumeric) {
      nodeRef.current.textContent = raw;
      return undefined;
    }
    const state = { value: 0 };
    const tween = gsap.to(state, {
      value: numeric,
      duration: 0.85,
      ease: 'power2.out',
      onUpdate: () => {
        nodeRef.current && (nodeRef.current.textContent = state.value.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }));
      },
    });
    return () => tween.kill();
  }, [raw, numeric, decimals, isNumeric]);

  return <span ref={nodeRef}>{isNumeric ? '0' : raw}</span>;
}

// `delta`: percent change vs previous period; omit (or null) when no history exists.
export default function MetricCard({
  label,
  value = 'N/A',
  unit,
  hint,
  delta,
  deltaLabel = 'vs last month',
  status,
  accent = 'amber',
}) {
  const hasDelta = typeof delta === 'number';
  const up = hasDelta && delta >= 0;
  return (
    <div className="helio-card metric-card p-4 sm:p-5">
      <p className="helio-label">{label}</p>
      <p className={`mt-3 break-words text-3xl font-bold tracking-tight tabular-nums ${accents[accent] ?? accents.amber}`}>
        <AnimatedMetric value={value} />
        {unit && value !== 'N/A' && <span className="ml-1 text-sm font-medium text-helio-muted">{unit}</span>}
      </p>
      {hasDelta && (
        <p className={`mt-1 text-xs font-medium tabular-nums ${up ? 'text-helio-positive' : 'text-helio-negative'}`}>
          {up ? '+' : '-'}{Math.abs(delta).toFixed(1)}% {deltaLabel}
        </p>
      )}
      {hint && <p className="mt-1 text-xs text-helio-muted">{hint}</p>}
      {status && <div className="mt-3">{status}</div>}
    </div>
  );
}
