import { Link } from 'react-router-dom';
import { SECTION_LINKS } from './LandingHeader';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-helio-cyan';

export default function LandingFooter() {
  return (
    <footer className="border-t border-helio-border bg-helio-sidebar">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2">
        <div>
          <p className="text-lg font-semibold tracking-tight text-helio-text">HelioMind</p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-helio-muted">
            A solar energy management platform: live sensor readings, machine-learning generation predictions,
            and a record of your predictions, usage and estimated savings.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:max-w-sm md:justify-self-end">
          {SECTION_LINKS.map((l) => (
            <a key={l.href} href={l.href} className={`text-helio-muted ${focus}`}>{l.label}</a>
          ))}
          <Link to="/login" className={`text-helio-text ${focus}`}>Login</Link>
          <Link to="/register" className={`text-helio-text ${focus}`}>Register</Link>
        </nav>
      </div>
      <div className="border-t border-helio-border">
        <div className="mx-auto max-w-6xl space-y-1 px-4 py-5 text-xs text-helio-muted sm:px-6">
          <p>Photograph: Sandia National Laboratories, U.S. Department of Energy (public domain).</p>
          <p>Predictions and savings shown in HelioMind are estimates, not verified electricity-bill savings.</p>
        </div>
      </div>
    </footer>
  );
}
