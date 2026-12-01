import { useState } from 'react';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import { describeAuthError } from '../utils/authErrors';
import { validateConfirm, validatePassword } from '../utils/validators';

/** Changes the password through the existing Supabase Auth flow (AuthContext.updatePassword). */
export default function PasswordForm() {
  const { updatePassword } = useAuth();
  const [pw, setPw] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ alert: null, saving: false });

  const submit = async (e) => {
    e.preventDefault();
    if (state.saving) return;
    const next = { password: validatePassword(pw.password), confirm: validateConfirm(pw.password, pw.confirm) };
    setErrors(next);
    setState({ alert: null, saving: false });
    if (next.password || next.confirm) return;
    setState({ alert: null, saving: true });
    const { error } = await updatePassword(pw.password);
    setState({
      saving: false,
      alert: error
        ? { tone: 'error', message: describeAuthError(error) }
        : { tone: 'success', message: 'Password updated successfully.' },
    });
    if (!error) setPw({ password: '', confirm: '' });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Alert tone={state.alert?.tone}>{state.alert?.message}</Alert>
      <TextField label="New password" type="password" autoComplete="new-password" value={pw.password}
        onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} error={errors.password} />
      <TextField label="Confirm password" type="password" autoComplete="new-password" value={pw.confirm}
        onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} error={errors.confirm} />
      <PrimaryButton type="submit" disabled={state.saving}>
        {state.saving ? 'Updating…' : 'Update password'}
      </PrimaryButton>
    </form>
  );
}
