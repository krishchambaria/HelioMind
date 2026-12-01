import { ArrowLeftRight, House, Sun } from 'lucide-react';

/** Visualises the state of the measured power feed; it never invents a reading. */
export default function EnergyFlow({ power }) {
  const available = typeof power === 'number' && Number.isFinite(power);
  const active = available && power > 0;
  const pulseDuration = active
    ? `${Math.max(0.85, 3.2 - Math.min(Math.abs(power), 100) / 45).toFixed(2)}s`
    : '3.2s';

  return (
    <section className="energy-flow-panel" aria-label="Solar energy flow visualization">
      <div className="energy-flow-heading">
        <div>
          <p className="helio-label">SYSTEM ENERGY FLOW</p>
          <h2 className="mt-1 text-base font-semibold">From sunlight to usable energy</h2>
        </div>
        <span className={`energy-flow-state ${active ? 'is-active' : ''}`}>
          <i /> {active ? 'POWER DETECTED' : available ? 'NO POWER OUTPUT' : 'AWAITING READING'}
        </span>
      </div>

      <div className={`energy-flow-track ${active ? 'is-active' : ''}`} style={{ '--flow-duration': pulseDuration }}>
        <div className="energy-flow-node">
          <span className="energy-flow-icon"><Sun size={19} /></span>
          <strong>Solar array</strong>
          <small>Photovoltaic input</small>
        </div>
        <div className="energy-flow-connector" aria-hidden="true">
          <span className="energy-flow-line" />
          <span className="energy-flow-particles"><i /><i /><i /></span>
        </div>
        <div className="energy-flow-node energy-flow-center">
          <span className="energy-flow-icon"><ArrowLeftRight size={19} /></span>
          <strong>Power output</strong>
          <small>{available ? `${power.toLocaleString(undefined, { maximumFractionDigits: 2 })} W measured` : 'No measurement'}</small>
        </div>
        <div className="energy-flow-connector" aria-hidden="true">
          <span className="energy-flow-line" />
          <span className="energy-flow-particles"><i /><i /><i /></span>
        </div>
        <div className="energy-flow-node">
          <span className="energy-flow-icon"><House size={19} /></span>
          <strong>Energy use</strong>
          <small>System destination</small>
        </div>
      </div>
      <p className="energy-flow-footnote">Animation indicates whether measured power is present; it is a visual aid, not an electrical flow measurement.</p>
    </section>
  );
}
