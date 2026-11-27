import type { Metadata } from 'next';
import TestManagementView from '@/features/admin/test-management/components/TestManagementView';

export const metadata: Metadata = {
  title: 'Test Management | INAI Bug Tracker',
};

export default function TestManagementPage() {
  return <TestManagementView />;
}
