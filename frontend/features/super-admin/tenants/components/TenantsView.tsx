'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { useDebounce } from '@/hooks/useDebounce';
import { getErrorMessage } from '@/lib/api-error';
import { useTenants } from '../hooks/useTenants';
import { usePlans } from '../hooks/usePlans';
import { useToggleTenantStatus } from '../hooks/useToggleTenantStatus';
import type { Tenant, TenantStatusFilter } from '../types/tenants.types';
import TenantStats from './TenantStats';
import TenantFilters from './TenantFilters';
import TenantsTable from './TenantsTable';
import CreateTenantModal from './CreateTenantModel';
import EditTenantModal from './EditTenantModal';
import ResetAdminPasswordModal from './ResetAdminPasswordModal';

export default function TenantsView() {
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [planId, setPlanId] = useState('all');
  const [status, setStatus] = useState<TenantStatusFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);
    const [editTenant, setEditTenant] = useState<Tenant | null>(null);
  const [resetTenant, setResetTenant] = useState<Tenant | null>(null);

  const debouncedSearch = useDebounce(search, 400);

  const { data: plans = [] } = usePlans();
  const { data, isFetching, isError, refetch } = useTenants({
    page,
    limit: pageSize,
    search: debouncedSearch,
    planId,
    status,
  });
  const toggle = useToggleTenantStatus();

  const togglingId = toggle.isPending ? (toggle.variables?.id ?? null) : null;

  const handleToggle = (tenant: Tenant) => {
    const next = !tenant.isActive;
    toggle.mutate(
      { id: tenant.id, isActive: next },
      {
        onSuccess: () => toast.success(`${tenant.name} ${next ? 'activated' : 'deactivated'}`),
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Tenant Management"
        subtitle="View and manage all registered tenants on the platform"
        action={
          <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
            Create Tenant
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <TenantStats />

        <TenantFilters
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          planId={planId}
          onPlanChange={(v) => {
            setPlanId(v);
            setPage(1);
          }}
          status={status}
          onStatusChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          plans={plans}
        />

        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load tenants.
          </Alert>
        )}

        <Box>
          <TenantsTable
            tenants={data?.items ?? []}
            loading={isFetching}
            togglingId={togglingId}
            onToggleStatus={handleToggle}
            onEdit={setEditTenant}
            onResetPassword={setResetTenant}
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={data?.total ?? 0}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </Box>
      </Box>

      <CreateTenantModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <EditTenantModal open={!!editTenant} tenant={editTenant} onClose={() => setEditTenant(null)} />
      <ResetAdminPasswordModal open={!!resetTenant} tenant={resetTenant} onClose={() => setResetTenant(null)} />
    </PageContainer>
  );
}