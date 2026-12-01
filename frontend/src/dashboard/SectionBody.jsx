import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import LoadingState from '../components/LoadingState';
import SecondaryButton from '../components/SecondaryButton';

export default function SectionBody({ section, isEmpty, emptyTitle, emptyDescription, onRetry, children }) {
  if (section.status === 'loading' && !section.data) return <LoadingState />;
  if (section.status === 'unavailable') {
    return <EmptyState title="Data unavailable" description={section.message} />;
  }
  if (section.status === 'error') {
    return (
      <div className="space-y-3 py-4">
        <Alert tone="error">{section.message}</Alert>
        <SecondaryButton onClick={onRetry}>Retry</SecondaryButton>
      </div>
    );
  }
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return children;
}
