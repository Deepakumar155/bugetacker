import type { Metadata } from 'next';
import DemoUsersView from '@/features/super-admin/demo-users/components/DemoUsersView';

export const metadata: Metadata = {
  title: 'Demo Logins | INAI Bug Tracker',
};

export default function DemoUsersPage() {
  return <DemoUsersView />;
}
