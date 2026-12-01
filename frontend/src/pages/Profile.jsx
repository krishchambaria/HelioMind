import Alert from '../components/Alert';
import LoadingState from '../components/LoadingState';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { useProfile } from '../hooks/useProfile';
import AccountDetails from '../profile-settings/AccountDetails';
import PasswordForm from '../profile-settings/PasswordForm';
import ProfileForm from '../profile-settings/ProfileForm';

export default function Profile() {
  const { profile, saving, outcome, serverFieldErrors, save, reload } = useProfile();

  return (
    <>
      <PageHeader title="Profile & Settings" subtitle="Manage your account details and password" />
      <div className="grid max-w-3xl gap-6">
        <SectionCard title="Profile">
          {profile.status === 'loading' && <LoadingState label="Loading profile" />}
          {profile.status === 'error' && !profile.data && (
            <div className="space-y-4">
              <Alert tone="error">{profile.message}</Alert>
              <SecondaryButton type="button" onClick={reload}>Try again</SecondaryButton>
            </div>
          )}
          {profile.data && (
            <>
              {profile.status === 'error' && <div className="mb-4"><Alert tone="error">{profile.message}</Alert></div>}
              <AccountDetails profile={profile.data} />
              <ProfileForm
                profile={profile.data}
                saving={saving}
                outcome={outcome}
                serverError={serverFieldErrors.full_name}
                onSave={save}
              />
            </>
          )}
        </SectionCard>

        <SectionCard title="Change password">
          <PasswordForm />
        </SectionCard>
      </div>
    </>
  );
}
