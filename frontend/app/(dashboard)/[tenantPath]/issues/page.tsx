import type { Metadata } from 'next';
import IssuesView from '@/features/admin/issues/components/IssuesView';

export const metadata: Metadata = {
  title: 'Issues & Bugs | INAI Bug Tracker',
};

export default function IssuesPage() {
  return <IssuesView />;
}
