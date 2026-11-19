import type { Metadata } from 'next';
import PlansView from '@/features/super-admin/plans/components/PlansView';

export const metadata: Metadata = {
  title: 'Plans | INAI Bug Tracer',
};

export default function PlansPage() {
  return <PlansView />;
}