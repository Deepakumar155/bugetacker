import type { Metadata } from 'next';
import DashboardView from '@/features/super-admin/dashboard/components/DashboardView';

export const metadata: Metadata = {
  title: 'Dashboard | INAI Bug Tracer',
};

export default function SuperAdminDashboardPage() {
  return <DashboardView />;
}