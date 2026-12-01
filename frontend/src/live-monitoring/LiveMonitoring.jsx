import { Activity, RefreshCw, Zap, Gauge, BatteryCharging } from 'lucide-react';
import Alert from '../components/Alert';
import MetricCard from '../components/MetricCard';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import StatusBadge from '../components/StatusBadge';
import { useMonitoringHistory } from '../hooks/useMonitoringHistory';
import { useMonitoringLive } from '../hooks/useMonitoringLive';
import HistoryTable from '../live-monitoring/HistoryTable';
import PerformanceChart from '../live-monitoring/PerformanceChart';
import StatusPanel from '../live-monitoring/StatusPanel';
import EnergyFlow from '../live-monitoring/EnergyFlow';
import { connectionMeta, sourceMeta } from '../live-monitoring/statusMeta';
import { formatDateTime, formatNumber, pctChange } from '../utils/format';

const CARDS = [
  { key: 'voltage', label: 'Voltage', unit: 'V', icon: Zap, accent: 'amber' },
  { key: 'current', label: 'Current', unit: 'A', icon: Activity, accent: 'cyan' },
  { key: 'power', label: 'Power', unit: 'W', icon: Gauge, accent: 'emerald' },
  { key: 'energy_kwh', label: 'Energy Generated', unit: 'kWh', icon: BatteryCharging, accent: 'emerald' },
];

export default function LiveMonitoring() {
  const { sections, loading, refresh } = useMonitoringLive();
  const history = useMonitoringHistory();

  const status = sections.status.data;
  const reading = sections.current.data?.reading;
  const previous = sections.current.data?.previous;
  const src = sourceMeta(status);
  const conn = status ? connectionMeta[status.connection] : null;
  const unavailable = ['unavailable', 'error'].includes(sections.current.status) ? sections.current : null;

  const cardStatus = (key) => {
    if (!reading) return <StatusBadge tone="muted">No Data Available</StatusBadge>;
    if (status?.connection === 'disconnected') return <StatusBadge tone="amber">Stale</StatusBadge>;
    const sensor = status?.sensors.find((s) => s.name === key);
    return sensor?.available === false || reading[key] == null
      ? <StatusBadge tone="red">Sensor error</StatusBadge>
      : <StatusBadge tone="emerald">OK</StatusBadge>;
  };

  const refreshAll = () => {
    refresh();
    history.refresh();
  };

  return (
    <>
      <PageHeader
        title="Live Monitoring"
        subtitle="Real-time solar system performance."
        actions={
          <>
            <StatusBadge tone={src.tone} dot>{src.label}</StatusBadge>
            {conn && <StatusBadge tone={conn.tone} dot>{conn.label}</StatusBadge>}
            <span className="font-mono text-xs text-helio-muted">
              Updated {status?.last_update ? formatDateTime(status.last_update) : '—'}
            </span>
            <SecondaryButton onClick={refreshAll} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </SecondaryButton>
          </>
        }
      />

      <div className="mb-4 space-y-2">
        {unavailable && <Alert tone={unavailable.status === 'error' ? 'error' : 'info'}>Readings: {unavailable.message}</Alert>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CARDS.map(({ key, label, unit, icon, accent }) => {
          const faulty = reading && reading[key] == null;
          return (
            <MetricCard
              key={key}
              label={label}
              unit={unit}
              icon={icon}
              accent={faulty ? 'red' : accent}
              value={formatNumber(reading?.[key], key === 'voltage' ? 2 : 3)}
              delta={reading && previous ? pctChange(reading[key], previous[key]) : null}
              deltaLabel="vs previous reading"
              status={cardStatus(key)}
            />
          );
        })}
      </div>

      <div className="mt-4"><EnergyFlow power={reading?.power} /></div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <PerformanceChart section={sections.chart} onRetry={refresh} />
        </div>
        <StatusPanel section={sections.status} onRetry={refresh} />
      </div>

      <div className="mt-4">
        <HistoryTable history={history} />
      </div>
    </>
  );
}
