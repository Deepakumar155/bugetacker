import type { Metadata } from 'next';
import TestManagementView from '@/features/admin/test-management/components/TestManagementView';

export const metadata: Metadata = {
  title: 'Test Management | INAI Bug Tracer',
};

export default function TestManagementPage() {
  return <TestManagementView />;
}
