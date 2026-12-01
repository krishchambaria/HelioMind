import { useState } from 'react';
import { Link } from 'react-router-dom';

export const SECTION_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'About', href: '#about' },
];

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-helio-cyan';
const loginClass = `inline-flex items-center rounded-md border border-helio-border px-4 py-2 text-sm font-medium text-helio-text ${focus}`;
const registerClass = `inline-flex items-center rounded-md bg-helio-amber px-4 py-2 text-sm font-semibold text-helio-bg ${focus}`;

export default function LandingHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-30 border-b border-helio-border bg-helio-bg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#home" className={`text-lg font-semibold tracking-tight text-helio-text ${focus}`}>HelioMind</a>

        <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
          {SECTION_LINKS.map((l) => (
            <a key={l.href} href={l.href} className={`text-sm text-helio-muted ${focus}`}>{l.label}</a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link to="/login" className={loginClass}>Login</Link>
          <Link to="/register" className={registerClass}>Register</Link>
        </div>

        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="landing-mobile-menu"
          className={`rounded-md border border-helio-border px-3 py-2 text-sm text-helio-text md:hidden ${focus}`}>
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      {open && (
        <div id="landing-mobile-menu" className="border-t border-helio-border bg-helio-sidebar px-4 py-4 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {SECTION_LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={close}
                className={`border-b border-helio-border py-3 text-sm text-helio-text ${focus}`}>{l.label}</a>
            ))}
          </nav>
          <div className="mt-4 flex gap-3">
            <Link to="/login" onClick={close} className={`${loginClass} flex-1 justify-center`}>Login</Link>
            <Link to="/register" onClick={close} className={`${registerClass} flex-1 justify-center`}>Register</Link>
          </div>
        </div>
      )}
    </header>
  );
}
