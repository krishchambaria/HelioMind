import { Clock, Compass, Gauge, Mountain, RefreshCw, Settings2, Target } from 'lucide-react';
import Alert from '../components/Alert';
import MetricCard from '../components/MetricCard';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import StatusBadge from '../components/StatusBadge';
import { useTrackerCommands } from '../hooks/useTrackerCommands';
import { useTrackerLive } from '../hooks/useTrackerLive';
import { sourceMeta } from '../live-monitoring/statusMeta';
import ModeControls from '../solar-tracker/ModeControls';
import { connectionMeta, modeLabel, stateMeta } from '../solar-tracker/statusMeta';
import TrackerPerformance from '../solar-tracker/TrackerPerformance';
import TrackerVisualization from '../solar-tracker/TrackerVisualization';
import { formatDateTime, formatNumber } from '../utils/format';

export default function SolarTracker() {
  const { sections, loading, refresh } = useTrackerLive();
  const commands = useTrackerCommands(refresh);

  const status = sections.status.data;
  const position = sections.position.data;
  const actual = position?.actual;
  const src = sourceMeta(status);
  const conn = status ? connectionMeta[status.connection] : null;
  const state = status?.state ? stateMeta[status.state] : null;
  const unavailable = ['unavailable', 'error'].includes(sections.status.status) ? sections.status : null;
  const hasEfficiency = status?.efficiency_percent != null;

  const badge = (tone, text) => <StatusBadge tone={tone}>{text}</StatusBadge>;
  const reported = (value) => (value == null ? badge('muted', 'No Data Available') : badge('emerald', 'Reported'));

  return (
    <>
      <PageHeader
        title="Solar Tracker"
        subtitle="Dual-axis solar panel tracking and positioning."
        actions={
          <>
            <StatusBadge tone={src.tone} dot>{src.label}</StatusBadge>
            {conn && <StatusBadge tone={conn.tone} dot>{conn.label}</StatusBadge>}
            {state && <StatusBadge tone={state.tone}>{state.label}</StatusBadge>}
            <span className="font-mono text-xs text-helio-muted">
              Updated {status?.last_update ? formatDateTime(status.last_update) : '—'}
            </span>
            <SecondaryButton onClick={refresh} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </SecondaryButton>
          </>
        }
      />

      <div className="mb-4 space-y-2">
        {unavailable && <Alert tone={unavailable.status === 'error' ? 'error' : 'info'}>Tracker: {unavailable.message}</Alert>}
        {status?.messages?.map((m) => (
          <Alert key={m} tone={['disconnected', 'device_error'].includes(status.connection) ? 'error' : 'info'}>{m}</Alert>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Azimuth" icon={Compass} accent="amber" unit="°" value={formatNumber(actual?.azimuth)}
          hint="Horizontal angle" status={reported(actual?.azimuth)} />
        <MetricCard label="Elevation" icon={Mountain} accent="cyan" unit="°" value={formatNumber(actual?.elevation)}
          hint="Vertical angle" status={reported(actual?.elevation)} />
        <MetricCard label="Tracking Mode" icon={Settings2} accent="cyan" value={status?.mode ? modeLabel[status.mode] : '—'}
          status={status?.mode ? badge('emerald', 'Reported') : badge('muted', 'No Data Available')} />
        <MetricCard label="Tracker Status" icon={Gauge} accent={state?.tone === 'red' ? 'red' : 'emerald'} value={state?.label ?? '—'}
          status={state ? badge(state.tone, state.label) : badge('muted', 'No Data Available')} />
        <MetricCard label="Last Movement" icon={Clock} accent="amber" value={status?.last_movement ? formatDateTime(status.last_movement) : '—'}
          status={status?.last_movement ? badge('emerald', 'Reported') : badge('muted', 'No Data Available')} />
        <MetricCard label="Tracking Efficiency" icon={Target} accent="emerald" unit="%"
          value={hasEfficiency ? formatNumber(status.efficiency_percent) : '—'}
          hint={hasEfficiency ? undefined : 'Requires supporting measurements'}
          status={hasEfficiency ? badge('emerald', 'Measured') : badge('muted', 'Not available')} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TrackerVisualization position={position} />
        </div>
        <ModeControls status={status} position={position} commands={commands} />
      </div>

      <div className="mt-4">
        <TrackerPerformance section={sections.history} onRetry={refresh} />
      </div>
    </>
  );
}
