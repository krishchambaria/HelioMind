// Tone names kept for compatibility with existing callers.
const accent = 'border-helio-accent/40 bg-helio-accent/10 text-helio-accent';
const secondary = 'border-helio-secondary/30 bg-helio-secondary/10 text-helio-secondary';
const positive = 'border-helio-positive/40 bg-helio-positive/10 text-helio-positive';
const negative = 'border-helio-negative/40 bg-helio-negative/10 text-helio-negative';

const tones = {
  accent,
  amber: accent,
  secondary,
  cyan: secondary,
  positive,
  emerald: positive,
  negative,
  red: negative,
  muted: 'border-helio-border bg-helio-card text-helio-muted',
};

export default function StatusBadge({ tone = 'muted', dot = false, children }) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-sm border px-2 py-1 text-[11px] font-semibold uppercase leading-none tracking-label ${tones[tone] ?? tones.muted}`}
    >
      {dot && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
