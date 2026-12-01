import { formatLongDate } from '../utils/format';

const memberSince = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : formatLongDate(d);
};

function Row({ label, value }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="font-mono text-[11px] uppercase tracking-wider text-helio-muted">{label}</dt>
      <dd className="break-all text-sm text-helio-text">{value}</dd>
    </div>
  );
}

/** Read-only account facts. Only values the backend actually returned are shown. */
export default function AccountDetails({ profile }) {
  const since = memberSince(profile.created_at);
  return (
    <dl className="mb-5 space-y-3 border-b border-helio-border pb-5">
      {profile.email && <Row label="Email" value={profile.email} />}
      {since && <Row label="Member since" value={since} />}
    </dl>
  );
}
