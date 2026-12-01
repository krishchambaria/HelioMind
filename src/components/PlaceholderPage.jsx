import { Construction } from 'lucide-react';
import EmptyState from './EmptyState';
import PageHeader from './PageHeader';
import SectionCard from './SectionCard';

export default function PlaceholderPage({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <SectionCard>
        <EmptyState icon={Construction} title={`${title} — coming soon`} description="This module has not been implemented yet." />
      </SectionCard>
    </>
  );
}
