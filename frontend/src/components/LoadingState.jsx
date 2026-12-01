export default function LoadingState({ label = 'Loading…' }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center py-12">
      <p className="helio-label">{label}</p>
    </div>
  );
}
