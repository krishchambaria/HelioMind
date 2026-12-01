import Alert from '../components/Alert';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { formatNumber } from '../utils/format';

const METRIC_LABELS = [['mae', 'MAE'], ['rmse', 'RMSE'], ['r2', 'R²']];

export default function ModelInfoPanel({ model }) {
  const d = model.data;
  const metrics = d?.metrics ? METRIC_LABELS.filter(([k]) => d.metrics[k] != null) : [];
  return (
    <SectionCard title="Model Transparency">
      <div className="space-y-4 text-sm text-helio-muted">
        <p>
          Predictions come from a pre-trained Stacking Ensemble. Inputs are the selected <span className="text-helio-text">year</span> and{' '}
          <span className="text-helio-text">month</span> plus predefined monthly environmental-condition profiles (irradiance, sunshine,
          cloud cover, rainfall, temperature, humidity) and fixed system parameters.
        </p>
        <Alert tone="info">
          These are model estimates, not live weather, sensor or hardware readings.
        </Alert>

        {model.status === 'loading' && <p className="font-mono text-xs uppercase tracking-wider">Loading model details…</p>}
        {model.status === 'error' && <Alert tone="error">Model details unavailable: {model.message}</Alert>}
        {d && (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider">Base estimators</dt>
                <dd className="mt-1 text-helio-text">{d.base_estimators.join(', ') || 'N/A'}</dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider">Final estimator</dt>
                <dd className="mt-1 text-helio-text">{d.final_estimator ?? 'N/A'}</dd>
              </div>
            </dl>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider">Evaluation metrics</p>
              {metrics.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {metrics.map(([k, label]) => (
                    <StatusBadge key={k} tone="emerald">{label}: {formatNumber(d.metrics[k])}</StatusBadge>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs">Not available. No evaluation results are bundled with the model files.</p>
              )}
            </div>
          </>
        )}
      </div>
    </SectionCard>
  );
}
