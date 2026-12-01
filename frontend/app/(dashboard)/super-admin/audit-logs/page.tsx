import type { Metadata } from 'next';
import AuditLogsView from '@/features/audit-logs/components/AuditLogsView';

export const metadata: Metadata = {
  title: 'Platform Audit Logs | INAI Bug Tracker',
};

export default function SuperAdminAuditLogsPage() {
  return <AuditLogsView mode="platform" />;
}
