import { useEffect, useState } from 'react';
import StatusBadge from './StatusBadge';
import { useApiHealth } from '../hooks/useApiHealth';

const apiTone = { loading: 'muted', ok: 'positive', error: 'negative' };
const apiLabel = { loading: 'Checking API', ok: 'API Online', error: 'API Offline' };

export default function TopStatusBar({ onMenuClick }) {
  const { status } = useApiHealth();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-helio-border bg-helio-sidebar px-4 sm:px-6">
      <button onClick={onMenuClick} aria-label="Open menu" className="btn-secondary !px-3 !py-1 text-xs lg:hidden">
        Menu
      </button>

      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <StatusBadge tone={apiTone[status]} dot>
          {apiLabel[status]}
        </StatusBadge>
      </div>

      <time className="hidden font-mono text-xs tabular-nums text-helio-muted sm:block">
        {now.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
        {' · '}
        {now.toLocaleTimeString()}
      </time>
    </header>
  );
}
