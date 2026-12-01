import { useId, useState } from 'react';

export default function TextField({ label, error, type = 'text', className = '', ...props }) {
  const id = useId();
  const errorId = `${id}-error`;
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';

  return (
    <div className={className}>
      <label htmlFor={id} className="helio-label mb-2 block">
        {label}
      </label>
      <div className={`helio-input flex items-center gap-2 px-3 ${error ? '!border-helio-negative/70' : ''}`}>
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="w-full bg-transparent py-3 text-sm text-helio-text placeholder:text-helio-muted/70 focus:outline-none focus-visible:outline-none"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="rounded-sm px-1 text-xs font-semibold uppercase tracking-label text-helio-muted transition-colors hover:text-helio-text"
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-helio-negative">
          {error}
        </p>
      )}
    </div>
  );
}
