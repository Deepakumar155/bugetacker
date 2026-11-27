import type { Metadata } from 'next';
import TenantsView from '@/features/super-admin/tenants/components/TenantsView';

export const metadata: Metadata = {
  title: 'Tenants | INAI Bug Tracker',
};

export default function TenantsPage() {
  return <TenantsView />;
}