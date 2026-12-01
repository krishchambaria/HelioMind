import { NavLink } from 'react-router-dom';
import { navItems } from '../config/navigation';
import { useAuth } from '../hooks/useAuth';

export default function Sidebar({ open, onClose }) {
  const { user, signOut } = useAuth();
  const displayName = user?.user_metadata?.full_name || user?.email;

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-black/60 lg:hidden ${open ? 'block' : 'hidden'}`}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-helio-border bg-helio-sidebar transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-3 border-b border-helio-border px-6">
          <p className="text-lg font-bold tracking-tight text-helio-text">HelioMind</p>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-sm px-2 py-1 text-xs font-semibold uppercase tracking-label text-helio-muted transition-colors hover:text-helio-text lg:hidden"
          >
            Close
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto p-3">
          <p className="helio-label px-3 pb-2 pt-3">Menu</p>
          <ul className="space-y-1">
            {navItems.map(({ label, path }) => (
              <li key={path}>
                <NavLink
                  to={path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border-helio-border bg-helio-card text-helio-text'
                        : 'border-transparent text-helio-muted hover:bg-helio-card hover:text-helio-text'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${isActive ? 'bg-helio-accent' : 'bg-transparent'}`}
                      />
                      {label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-3 border-t border-helio-border p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-helio-text">{displayName}</p>
            {user?.user_metadata?.full_name && (
              <p className="truncate text-xs text-helio-muted">{user.email}</p>
            )}
          </div>
          <button onClick={signOut} className="btn-secondary !px-3 !py-1 text-xs">
            Log out
          </button>
        </div>
      </aside>
    </>
  );
}
