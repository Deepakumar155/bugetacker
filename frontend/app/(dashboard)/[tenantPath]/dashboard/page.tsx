import type { Metadata } from 'next';
import AdminDashboardView from '@/features/admin/dashboard/components/AdminDashboardView';

export const metadata: Metadata = {
  title: 'Dashboard | INAI Bug Tracker',
};

export default function AdminDashboardPage() {
  return <AdminDashboardView />;
}