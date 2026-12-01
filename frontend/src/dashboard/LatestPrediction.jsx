import Alert from '../components/Alert';
import LoadingState from '../components/LoadingState';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import { MONTHS } from '../ml-prediction/constants';
import { formatNumber } from '../utils/format';

const NO_PREDICTION = 'No prediction available. Make your first prediction to see results here.';

const targetPeriod = (item) => (item ? `${MONTHS[item.month - 1] ?? item.month} ${item.year}` : '-');

const num = (v) => (v === null || v === undefined ? '-' : formatNumber(v));
const text = (v) => (v === null || v === undefined || v === '' ? '-' : String(v));

function predictedOn(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// Empty state: numeric fields show 0, text and date fields show '-'. Nothing here is sample data.
function rows(item) {
  if (!item) {
    return {
      predicted: '-',
      inputs: [
        ['Year', '-'],
        ['Month', '-'],
        ['Monthly usage (kWh)', '0'],
        ['Existing credits (pts)', '0'],
        ['Electricity tariff (₹/kWh)', '0'],
      ],
      outputs: [
        ['Predicted generation (kWh)', '0'],
        ['Energy balance (kWh)', '0'],
        ['Balance status', '-'],
        ['Credits used (pts)', '0'],
        ['Remaining credits (pts)', '0'],
        ['Grid energy required (kWh)', '0'],
        ['Estimated savings (₹)', '0'],
      ],
    };
  }
  const status = item.balance_status ? item.balance_status[0].toUpperCase() + item.balance_status.slice(1) : null;
  return {
    predicted: predictedOn(item.created_at),
    inputs: [
      ['Year', text(item.year)],
      ['Month', text(MONTHS[item.month - 1])],
      ['Monthly usage (kWh)', num(item.consumption_kwh)],
      ['Existing credits (pts)', num(item.existing_credits)],
      ['Electricity tariff (₹/kWh)', num(item.tariff_per_kwh)],
    ],
    outputs: [
      ['Predicted generation (kWh)', num(item.generation_kwh)],
      ['Energy balance (kWh)', num(item.balance_kwh)],
      ['Balance status', text(status)],
      ['Credits used (pts)', num(item.credits_used)],
      ['Remaining credits (pts)', num(item.credits_remaining)],
      ['Grid energy required (kWh)', num(item.grid_energy_kwh)],
      ['Estimated savings (₹)', num(item.savings_inr)],
    ],
  };
}

function Group({ title, items }) {
  return (
    <div>
      <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-helio-muted">{title}</p>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-helio-muted">{label}</dt>
            <dd className="mt-0.5 break-words text-lg font-semibold text-helio-text">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function LatestPrediction({ status, item, message, retrying = false, onRetry, onSignIn }) {
  // Until the first successful load there is nothing true to show, so no zeros or dashes are drawn.
  if (status === 'loading') {
    return (
      <SectionCard title="Latest Prediction">
        <LoadingState label="Loading latest prediction…" />
      </SectionCard>
    );
  }
  const failed = status === 'error' || status === 'auth' || status === 'invalid';
  const actions = (
    <span className="inline-flex gap-3">
      <button onClick={onRetry} disabled={retrying} className="underline disabled:opacity-60">
        {retrying ? 'Retrying…' : 'Retry'}
      </button>
      {status === 'auth' && onSignIn && <button onClick={onSignIn} className="underline">Sign in again</button>}
    </span>
  );
  // A failure is never shown as the "no prediction" empty state: with no earlier data only the error is drawn.
  if (failed && !item) {
    return (
      <SectionCard title="Latest Prediction">
        <div className="space-y-3 py-2">
          <Alert tone="error">{message}</Alert>
          <SecondaryButton onClick={onRetry} disabled={retrying}>{retrying ? 'Retrying…' : 'Retry'}</SecondaryButton>
          {status === 'auth' && onSignIn && <SecondaryButton onClick={onSignIn}>Sign in again</SecondaryButton>}
        </div>
      </SectionCard>
    );
  }

  const view = rows(item);
  return (
    <SectionCard
      title="Latest Prediction"
      actions={
        <span className="font-mono text-xs text-helio-muted">
          Target period: {targetPeriod(item)} · Predicted on: {view.predicted}
        </span>
      }
    >
      <div className="space-y-5">
        {failed && (
          <Alert tone="error">
            {message} The latest prediction could not be refreshed. These are the values from the last successful load.{' '}
            {actions}
          </Alert>
        )}
        {!item && <Alert tone="info">{NO_PREDICTION}</Alert>}
        <Group title="Inputs" items={view.inputs} />
        <Group title="Results" items={view.outputs} />
      </div>
    </SectionCard>
  );
}
