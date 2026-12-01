import { Link } from 'react-router-dom';
import Alert from '../components/Alert';
import { isSupabaseConfigured } from '../services/supabaseClient';

export default function AuthLayout({ title, subtitle, children, backTo, backLabel = 'Back' }) {
  return (
    <div className="auth-shell min-h-screen bg-helio-bg text-helio-text">
      <aside className="auth-editorial" aria-label="HelioMind introduction">
        <div className="auth-editorial-top">
          <Link to="/" className="auth-brand"><span className="auth-brand-mark">H</span> HELIOMIND</Link>
          <span className="auth-edition">SOLAR INTELLIGENCE / 01</span>
        </div>
        <div className="auth-editorial-copy">
          <p className="auth-kicker"><i /> INTELLIGENCE IN EVERY SUNRAY</p>
          <h2>Energy<br /><span>in motion.</span></h2>
          <p>Monitor your solar system, understand its performance, and make informed energy decisions.</p>
        </div>
        <div className="auth-orbit" aria-hidden="true">
          <div className="auth-orbit-core" />
          <div className="auth-orbit-ring auth-orbit-ring-one" />
          <div className="auth-orbit-ring auth-orbit-ring-two" />
          <span className="auth-orbit-sun" />
        </div>
        <div className="auth-editorial-bottom"><span>DUAL-AXIS SOLAR TECHNOLOGY</span><span>HELIOMIND © 2026</span></div>
      </aside>

      <main className="auth-main">
        <div className="auth-form-wrap">
          {backTo && (
            <Link to={backTo} className="mb-7 inline-flex items-center gap-2 text-sm text-helio-muted transition-colors hover:text-helio-accent">
              <span aria-hidden="true">←</span> {backLabel}
            </Link>
          )}
          <div className="auth-mobile-brand"><span className="auth-brand-mark">H</span> HELIOMIND</div>
          <div className="auth-form-card">
            <p className="auth-form-kicker">YOUR ENERGY, UNDERSTOOD</p>
            <h1 className="text-3xl font-bold tracking-tight text-helio-text">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-helio-muted">{subtitle}</p>}
            {!isSupabaseConfigured && (
              <div className="mt-4">
                <Alert tone="error">Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.</Alert>
              </div>
            )}
            <div className="mt-7">{children}</div>
          </div>
          <p className="auth-privacy-note">SECURE ACCESS · YOUR SOLAR DATA STAYS YOURS</p>
        </div>
      </main>
    </div>
  );
}
