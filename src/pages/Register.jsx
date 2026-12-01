import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import TextField from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import { useCooldown } from '../hooks/useCooldown';
import AuthLayout from '../layouts/AuthLayout';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { describeAuthError, isRateLimited } from '../utils/authErrors';
import { validateConfirm, validateEmail, validateFullName, validatePassword } from '../utils/validators';

const COOLDOWN_SECONDS = 60;

export default function Register() {
  const { signUp, resendConfirmation } = useAuth();
  const navigate = useNavigate();
  const { seconds: cooldown, start: startCooldown } = useCooldown();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [resend, setResend] = useState({ sending: false, tone: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const resending = useRef(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const next = {
      fullName: validateFullName(form.fullName),
      email: validateEmail(form.email),
      password: validatePassword(form.password),
      confirm: validateConfirm(form.password, form.confirm),
    };
    setErrors(next);
    setFormError('');
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    const email = form.email.trim();
    const { error, needsConfirmation } = await signUp({ fullName: form.fullName.trim(), email, password: form.password });
    setSubmitting(false);
    if (error) return setFormError(describeAuthError(error));
    if (needsConfirmation) {
      setPendingEmail(email);
      setResend({ sending: false, tone: '', message: '' });
      startCooldown(COOLDOWN_SECONDS);
      setForm({ fullName: '', email: '', password: '', confirm: '' });
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  const onResend = async () => {
    if (resending.current || cooldown > 0) return;
    resending.current = true;
    setResend({ sending: true, tone: '', message: '' });
    const { error } = await resendConfirmation(pendingEmail);
    resending.current = false;
    if (error) {
      setResend({ sending: false, tone: 'error', message: describeAuthError(error) });
      if (isRateLimited(error)) startCooldown(COOLDOWN_SECONDS);
      return;
    }
    setResend({ sending: false, tone: 'success', message: `Verification email sent to ${pendingEmail}.` });
    startCooldown(COOLDOWN_SECONDS);
  };

  if (pendingEmail) {
    return (
      <AuthLayout title="Verify your email" subtitle="One more step to activate your account">
        <div className="space-y-4">
          <Alert tone="success">{`Account created. We sent a verification link to ${pendingEmail}.`}</Alert>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-helio-muted">
            <li>Open the email from HelioMind (check your spam folder too).</li>
            <li>Click the verification link.</li>
            <li>Return here and sign in.</li>
          </ol>
          <SecondaryButton type="button" onClick={onResend} disabled={resend.sending || cooldown > 0}
            className="w-full border-helio-cyan/40 text-helio-cyan">
            {resend.sending ? 'Sending…' : cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend verification email'}
          </SecondaryButton>
          <Alert tone={resend.tone || 'info'}>{resend.message}</Alert>
          <Link to="/login" className="block text-center text-sm text-helio-amber hover:text-helio-cyan">
            Go to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Enter your details to register">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Alert tone="error">{formError}</Alert>
        <TextField label="Full name" autoComplete="name" placeholder="Your name"
          value={form.fullName} onChange={set('fullName')} error={errors.fullName} />
        <TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com"
          value={form.email} onChange={set('email')} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="new-password" placeholder="Min 8 chars, Aa + 1"
          value={form.password} onChange={set('password')} error={errors.password} />
        <TextField label="Confirm password" type="password" autoComplete="new-password" placeholder="Repeat password"
          value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        <PrimaryButton type="submit" disabled={submitting || !isSupabaseConfigured} className="w-full">
          {submitting ? 'Creating account…' : 'Register'}
        </PrimaryButton>
      </form>
      <p className="mt-6 text-center text-sm text-helio-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-helio-amber hover:text-helio-cyan">Sign in</Link>
      </p>
    </AuthLayout>
  );
}
