import type { Metadata } from 'next';
import PlansView from '@/features/super-admin/plans/components/PlansView';

export const metadata: Metadata = {
  title: 'Plans | INAI Bug Tracker',
};

export default function PlansPage() {
  return <PlansView />;
}