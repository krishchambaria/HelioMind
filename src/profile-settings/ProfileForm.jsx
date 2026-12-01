import { useEffect, useState } from 'react';
import Alert from '../components/Alert';
import PrimaryButton from '../components/PrimaryButton';
import TextField from '../components/TextField';
import { validateFullName } from '../utils/validators';

export default function ProfileForm({ profile, saving, outcome, serverError, onSave }) {
  const saved = profile.full_name ?? '';
  const [fullName, setFullName] = useState(saved);
  const [error, setError] = useState('');

  // Follow the saved value (initial load, and after a successful update).
  useEffect(() => {
    setFullName(saved);
    setError('');
  }, [saved]);

  const unchanged = fullName.trim() === saved.trim();

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const invalid = validateFullName(fullName);
    setError(invalid);
    if (invalid) return;
    await onSave(fullName.trim());
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Alert tone={outcome?.tone}>{outcome?.message}</Alert>
      <TextField
        label="Full name"
        autoComplete="name"
        maxLength={100}
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={error || serverError}
      />
      <PrimaryButton type="submit" disabled={saving || unchanged}>
        {saving ? 'Saving…' : 'Save changes'}
      </PrimaryButton>
    </form>
  );
}
