import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import AuthLayout from '../layouts/AuthLayout';
import { isSupabaseConfigured } from '../services/supabaseClient';
import { describeAuthError } from '../utils/authErrors';
import { validateConfirm, validatePassword } from '../utils/validators';

export default function ResetPassword() {
  const { user, loading, recovery, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const next = {
      password: validatePassword(form.password),
      confirm: validateConfirm(form.password, form.confirm),
    };
    setErrors(next);
    setFormError('');
    if (next.password || next.confirm) return;

    setSubmitting(true);
    const { error } = await updatePassword(form.password);
    setSubmitting(false);
    if (error) return setFormError(describeAuthError(error));
    setSuccess('Password updated successfully. Redirecting to sign in…');
    await signOut();
    setTimeout(() => navigate('/login', { replace: true }), 1500);
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-helio-bg">
        <LoadingState label="Verifying reset link…" />
      </div>
    );
  }

  if (!user && !success) {
    return (
      <AuthLayout title="Link invalid or expired" subtitle="Request a new password reset link to continue.">
        <Link to="/forgot-password" className="text-sm text-helio-amber hover:text-helio-cyan">
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  if (!recovery && !success) {
    return (
      <AuthLayout title="Reset link required" subtitle="Open the reset link from your email to set a new password.">
        <Link to="/dashboard" className="text-sm text-helio-amber hover:text-helio-cyan">
          Go to dashboard
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set a new password" subtitle="Choose a strong password for your account">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Alert tone="error">{formError}</Alert>
        <Alert tone="success">{success}</Alert>
        <TextField label="New password" type="password" autoComplete="new-password"
          value={form.password} onChange={set('password')} error={errors.password} />
        <TextField label="Confirm password" type="password" autoComplete="new-password"
          value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        <PrimaryButton type="submit" disabled={submitting || Boolean(success) || !isSupabaseConfigured} className="w-full">
          {submitting ? 'Updating…' : 'Update password'}
        </PrimaryButton>
      </form>
    </AuthLayout>
  );
}
