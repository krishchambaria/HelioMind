import { useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import { useCooldown } from '../hooks/useCooldown';
import AuthLayout from '../layouts/AuthLayout';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { describeAuthError, isRateLimited } from '../utils/authErrors';
import { validateEmail } from '../utils/validators';

const COOLDOWN_SECONDS = 60;

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const { seconds: cooldown, start: startCooldown } = useCooldown();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [alert, setAlert] = useState({ tone: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting || cooldown > 0) return;
    const err = validateEmail(email);
    setFieldError(err);
    setAlert({ tone: '', message: '' });
    if (err) return;

    setSubmitting(true);
    const { error } = await resetPassword(email.trim());
    setSubmitting(false);

    if (error) {
      // Supabase only reports "user_not_found" if the project exposes it; otherwise it never reveals
      // whether an account exists, so any other failure is shown as the generic error it is.
      setAlert({ tone: 'error', message: describeAuthError(error) });
      if (isRateLimited(error)) startCooldown(COOLDOWN_SECONDS);
      return;
    }
    setAlert({ tone: 'success', message: 'Password reset link sent successfully! Please check your email inbox.' });
    startCooldown(COOLDOWN_SECONDS);
  };

  const label = submitting ? 'Sending…' : cooldown > 0 ? `Try again in ${cooldown}s` : 'Send reset link';

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to set a new password">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Alert tone={alert.tone || 'info'}>{alert.message}</Alert>
        {alert.tone === 'success' && (
          <p className="text-xs text-helio-muted">
            Nothing arrived after a few minutes? Check your spam folder and confirm the address is correct.
          </p>
        )}
        <TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError} />
        <PrimaryButton type="submit" disabled={submitting || cooldown > 0 || !isSupabaseConfigured} className="w-full">
          {label}
        </PrimaryButton>
      </form>
      <Link to="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm text-helio-cyan hover:text-helio-amber">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
