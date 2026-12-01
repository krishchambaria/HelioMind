export default function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <p className="text-base font-semibold text-helio-text">{title}</p>
      {description && <p className="max-w-sm text-sm text-helio-muted">{description}</p>}
    </div>
  );
}
