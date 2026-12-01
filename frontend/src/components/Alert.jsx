const tones = {
  error: 'border-helio-negative/40 bg-helio-negative/10 text-helio-negative',
  success: 'border-helio-positive/40 bg-helio-positive/10 text-helio-positive',
  info: 'border-helio-border bg-helio-card text-helio-secondary',
};

export default function Alert({ tone = 'info', children }) {
  if (!children) return null;
  return (
    <div role="alert" className={`rounded-md border px-4 py-3 text-sm leading-relaxed ${tones[tone] ?? tones.info}`}>
      {children}
    </div>
  );
}
