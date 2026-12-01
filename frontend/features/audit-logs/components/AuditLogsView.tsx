'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import { useToast } from '@/components/feedback/Toast/Toast';
import { useDebounce } from '@/hooks/useDebounce';
import { getErrorMessage } from '@/lib/api-error';
import { exportAuditLogsCsv } from '@/api/audit-logs.api';
import { getTenants } from '@/api/tenants.api';
import { useAuditLogs, useAuditLogStats } from '../hooks/useAuditLogs';
import type { AuditLogItem, AuditLogMode } from '../types/audit-logs.types';
import AuditLogStatsBar from './AuditLogStatsBar';
import AuditLogFiltersBar from './AuditLogFiltersBar';
import AuditLogsTable from './AuditLogsTable';
import AuditLogDetailDrawer from './AuditLogDetailDrawer';

interface AuditLogsViewProps {
  mode: AuditLogMode;
}

export default function AuditLogsView({ mode }: AuditLogsViewProps) {
  const toast = useToast();
  const isPlatform = mode === 'platform';

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('all');
  const [tenantId, setTenantId] = useState('all');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [exporting, setExporting] = useState(false);

  const debouncedSearch = useDebounce(search, 350);

  const { data: tenantsData } = useQuery({
    queryKey: ['audit-logs-tenant-options'],
    queryFn: () =>
      getTenants({
        page: 1,
        limit: 100,
        search: '',
        planId: 'all',
        status: 'all',
      }),
    enabled: isPlatform,
  });

  const { data, isFetching, isError, refetch } = useAuditLogs(mode, {
    page,
    limit: pageSize,
    scope: isPlatform ? scope : undefined,
    tenant_id: isPlatform ? tenantId : undefined,
    category,
    severity,
    status,
    search: debouncedSearch,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  });

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useAuditLogStats(
    mode,
    isPlatform ? { scope, tenant_id: tenantId } : undefined,
  );

  const handleFilterChange = (patch: Record<string, string>) => {
    setPage(1);
    if ('search' in patch) setSearch(patch.search);
    if ('scope' in patch) setScope(patch.scope);
    if ('tenantId' in patch) setTenantId(patch.tenantId);
    if ('category' in patch) setCategory(patch.category);
    if ('severity' in patch) setSeverity(patch.severity);
    if ('status' in patch) setStatus(patch.status);
    if ('dateFrom' in patch) setDateFrom(patch.dateFrom);
    if ('dateTo' in patch) setDateTo(patch.dateTo);
  };

  const handleRefresh = () => {
    refetch();
    refetchStats();
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportAuditLogsCsv(mode, {
        scope: isPlatform ? scope : undefined,
        tenant_id: isPlatform ? tenantId : undefined,
        category,
        severity,
        status,
        search: debouncedSearch,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      toast.success('Audit logs exported to CSV');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const tenantOptions = (tenantsData?.items ?? []).map((t) => ({
    id: t.id,
    name: t.name,
  }));

  return (
    <PageContainer>
      <PageHeader
        title={isPlatform ? 'Platform Audit Logs' : 'Workspace Audit Logs'}
        subtitle={
          isPlatform
            ? 'Monitor platform-wide security, tenant lifecycle, and billing activity across all workspaces'
            : 'Track authentication, user and role changes, and workspace configuration updates'
        }
        action={
          <Box sx={{ display: 'flex', gap: 1 }}>
            <MuiButton
              variant="outlined"
              startIcon={<RefreshOutlinedIcon />}
              onClick={handleRefresh}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              Refresh
            </MuiButton>
            <MuiButton
              variant="contained"
              startIcon={<DownloadOutlinedIcon />}
              onClick={handleExport}
              disabled={exporting}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {exporting ? 'Exporting...' : 'Export CSV'}
            </MuiButton>
          </Box>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <AuditLogStatsBar stats={stats} loading={statsLoading} />

        <AuditLogFiltersBar
          mode={mode}
          search={search}
          scope={scope}
          tenantId={tenantId}
          category={category}
          severity={severity}
          status={status}
          dateFrom={dateFrom}
          dateTo={dateTo}
          tenants={tenantOptions}
          onChange={handleFilterChange}
        />

        {isError && (
          <Alert severity="error">
            Unable to load audit logs. Please check your permissions or try again.
          </Alert>
        )}

        <AuditLogsTable
          mode={mode}
          items={data?.items ?? []}
          loading={isFetching}
          onSelect={setSelectedLog}
        />

        <Pagination
          page={page}
          pageSize={pageSize}
          total={data?.total ?? 0}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </Box>

      <AuditLogDetailDrawer log={selectedLog} onClose={() => setSelectedLog(null)} />
    </PageContainer>
  );
}
