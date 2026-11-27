
import type { Metadata } from 'next';
import UsersView from '@/features/admin/users/components/UsersView';

export const metadata: Metadata = {
  title: 'Users | INAI Bug Tracker',
};

export default function UsersPage() {
  return <UsersView />;
}
