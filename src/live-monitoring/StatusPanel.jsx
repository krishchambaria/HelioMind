import Alert from '../components/Alert';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import SectionBody from '../dashboard/SectionBody';
import { formatDateTime } from '../utils/format';
import { connectionMeta, sourceMeta } from './statusMeta';

const Row = ({ label, children }) => (
  <div className="flex items-center justify-between gap-3 border-b border-helio-border/60 py-2.5 text-sm last:border-0">
    <span className="text-helio-muted">{label}</span>
    <span className="text-right font-mono text-helio-text">{children}</span>
  </div>
);

const sensorLabels = { voltage: 'Voltage', current: 'Current', power: 'Power', energy_kwh: 'Energy' };

export default function StatusPanel({ section, onRetry }) {
  const d = section.data;
  const conn = d && connectionMeta[d.connection];
  const src = sourceMeta(d);
  return (
    <SectionCard title="System Status">
      <SectionBody section={section} isEmpty={!d} onRetry={onRetry} emptyTitle="No status" emptyDescription="Status is not available.">
        {d && (
          <>
            <Row label="Connection"><StatusBadge tone={conn.tone} dot>{conn.label}</StatusBadge></Row>
            <Row label="Data source"><StatusBadge tone={src.tone}>{src.label}</StatusBadge></Row>
            <Row label="Last successful update">{d.last_update ? formatDateTime(d.last_update) : 'N/A'}</Row>
            <Row label="Monitoring">{d.monitoring_active ? 'Active' : 'Inactive'}</Row>
            <div className="py-2.5">
              <p className="mb-2 text-sm text-helio-muted">Sensor availability</p>
              <div className="flex flex-wrap gap-2">
                {d.sensors.map((s) => (
                  <StatusBadge key={s.name} tone={s.available === true ? 'emerald' : s.available === false ? 'red' : 'muted'}>
                    {sensorLabels[s.name] ?? s.name}: {s.available === true ? 'OK' : s.available === false ? 'Error' : 'Unknown'}
                  </StatusBadge>
                ))}
              </div>
            </div>
            {d.messages.length > 0 && (
              <div className="mt-2 space-y-2">
                {d.messages.map((m) => (
                  <Alert key={m} tone="error">{m}</Alert>
                ))}
              </div>
            )}
          </>
        )}
      </SectionBody>
    </SectionCard>
  );
}
