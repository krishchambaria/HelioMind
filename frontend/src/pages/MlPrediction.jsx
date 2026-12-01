import { Brain, RefreshCw } from 'lucide-react';
import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import LoadingState from '../components/LoadingState';
import PageHeader from '../components/PageHeader';
import SecondaryButton from '../components/SecondaryButton';
import SectionCard from '../components/SectionCard';
import StatusBadge from '../components/StatusBadge';
import { usePrediction } from '../hooks/usePrediction';
import ModelInfoPanel from '../ml-prediction/ModelInfoPanel';
import PredictionCharts from '../ml-prediction/PredictionCharts';
import PredictionForm from '../ml-prediction/PredictionForm';
import PredictionHistory from '../ml-prediction/PredictionHistory';
import PredictionResults from '../ml-prediction/PredictionResults';

export default function MlPrediction() {
  const { model, history, result, predicting, error, serverFieldErrors, predict, loadHistory } = usePrediction();

  return (
    <>
      <PageHeader
        title="ML Prediction"
        subtitle="Monthly solar generation forecast and energy-credit outlook"
        actions={
          <>
            <StatusBadge tone="cyan">Stacking Ensemble</StatusBadge>
            <SecondaryButton onClick={loadHistory}>
              <RefreshCw size={14} /> Refresh history
            </SecondaryButton>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <PredictionForm onSubmit={predict} predicting={predicting} serverErrors={serverFieldErrors} />
        </div>
        <div className="space-y-4 lg:col-span-2">
          {error && <Alert tone="error">{error}</Alert>}
          {predicting && !result && (
            <SectionCard><LoadingState label="Running prediction…" /></SectionCard>
          )}
          {!predicting && !result && !error && (
            <SectionCard>
              <EmptyState
                icon={Brain}
                title="No prediction yet"
                description="Choose a year and month, enter your usage, credits and tariff, then press Predict."
              />
            </SectionCard>
          )}
          {result && (
            <div className={predicting ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
              <PredictionResults result={result} />
            </div>
          )}
        </div>
      </div>

      {result && (
        <div className={`mt-4 space-y-4 ${predicting ? 'opacity-60 transition-opacity' : 'transition-opacity'}`}>
          <PredictionCharts result={result} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PredictionHistory history={history} onRetry={loadHistory} />
        <ModelInfoPanel model={model} />
      </div>
    </>
  );
}
