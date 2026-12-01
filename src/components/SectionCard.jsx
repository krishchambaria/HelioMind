export default function SectionCard({ title, actions, children, className = '' }) {
  return (
    <section className={`helio-card p-4 sm:p-6 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="helio-label">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
