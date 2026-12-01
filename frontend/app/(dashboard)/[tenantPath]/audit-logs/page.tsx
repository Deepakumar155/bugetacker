import type { Metadata } from 'next';
import AuditLogsView from '@/features/audit-logs/components/AuditLogsView';

export const metadata: Metadata = {
  title: 'Audit Logs | INAI Bug Tracker',
};

export default function TenantAuditLogsPage() {
  return <AuditLogsView mode="tenant" />;
}
