import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import TextField from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import AuthLayout from '../layouts/AuthLayout';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { describeAuthError, isEmailNotConfirmed, isRateLimited } from '../utils/authErrors';
import { validateEmail } from '../utils/validators';

const RESEND_COOLDOWN_SECONDS = 60;

export default function Login() {
  const { signIn, resendConfirmation } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resend, setResend] = useState({ sending: false, tone: '', message: '' });
  const [cooldown, setCooldown] = useState(0);
  const resending = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const next = {
      email: validateEmail(form.email),
      password: form.password ? '' : 'Password is required',
    };
    setErrors(next);
    setFormError('');
    setUnconfirmed(false);
    setResend((r) => ({ ...r, tone: '', message: '' }));
    if (next.email || next.password) return;

    setSubmitting(true);
    const { error } = await signIn({ email: form.email.trim(), password: form.password, remember: form.remember });
    setSubmitting(false);
    if (error) {
      if (isEmailNotConfirmed(error)) {
        setUnconfirmed(true);
        return setFormError('Your email address has not been confirmed yet. Check your inbox (and spam folder) for the confirmation link, or request a new one below.');
      }
      return setFormError(describeAuthError(error));
    }
    navigate(location.state?.from?.pathname ?? '/dashboard', { replace: true });
  };

  const onResend = async () => {
    if (resending.current || cooldown > 0) return;
    resending.current = true;
    setResend({ sending: true, tone: '', message: '' });
    const { error } = await resendConfirmation(form.email.trim());
    resending.current = false;
    if (error) {
      const limited = isRateLimited(error);
      setResend({ sending: false, tone: 'error', message: describeAuthError(error) });
      if (limited) setCooldown(RESEND_COOLDOWN_SECONDS);
      return;
    }
    setResend({ sending: false, tone: 'success', message: `Confirmation email sent to ${form.email.trim()}. Check your inbox.` });
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your HelioMind account" backTo="/" backLabel="Back to home">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Alert tone="error">{formError}</Alert>
        {unconfirmed && (
          <div className="space-y-3">
            <SecondaryButton type="button" onClick={onResend} disabled={resend.sending || cooldown > 0}
              className="w-full border-helio-cyan/40 text-helio-cyan">
              {resend.sending ? 'Sending…' : cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend Confirmation Email'}
            </SecondaryButton>
            <Alert tone={resend.tone || undefined}>{resend.message}</Alert>
          </div>
        )}
        <TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com"
          value={form.email} onChange={set('email')} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="current-password" placeholder="Password"
          value={form.password} onChange={set('password')} error={errors.password} />
        <div className="flex items-center justify-between text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-helio-muted">
            <input type="checkbox" checked={form.remember} onChange={set('remember')} className="accent-helio-amber" />
            Remember me
          </label>
          <Link to="/forgot-password" className="text-helio-cyan hover:text-helio-amber">
            Forgot password?
          </Link>
        </div>
        <PrimaryButton type="submit" disabled={submitting || !isSupabaseConfigured} className="w-full">
          {submitting ? 'Signing in…' : 'Sign in'}
        </PrimaryButton>
      </form>
      <p className="mt-6 text-center text-sm text-helio-muted">
        New to HelioMind?{' '}
        <Link to="/register" className="text-helio-amber hover:text-helio-cyan">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
