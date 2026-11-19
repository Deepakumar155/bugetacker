'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import ListToolbar from '@/components/data-display/ListToolbar/ListToolbar';
import UsageBar from '@/components/data-display/UsageBar/UsageBar';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { usePagedList } from '@/hooks/usePagedList';
import { useUsers } from '../hooks/useUsers';
import { useTenantUsage } from '../hooks/useTenantUsage';
import { useToggleUserStatus } from '../hooks/useToggleUserStatus';
import type { TenantUser, UserRoleFilter, UserStatusFilter } from '../types/users.types';
import UsersTable from './UsersTable';
import CreateUserModal from './CreateUserModal';

const ROLE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'developer', label: 'Developer' },
  { value: 'tester', label: 'Tester' },
];

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export default function UsersView() {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const list = usePagedList({ role: 'all', status: 'all' });

  const { data: usage } = useTenantUsage();
  const { data, isFetching, isError, refetch } = useUsers({
    page: list.page,
    limit: list.pageSize,
    search: list.debouncedSearch,
    role: list.filters.role as UserRoleFilter,
    status: list.filters.status as UserStatusFilter,
  });
  const toggle = useToggleUserStatus();
  const togglingId = toggle.isPending ? (toggle.variables?.id ?? null) : null;

  const handleToggle = (user: TenantUser) => {
    const next = !user.isActive;
    toggle.mutate(
      { id: user.id, isActive: next },
      {
        onSuccess: () => toast.success(`${user.name} ${next ? 'activated' : 'deactivated'}`),
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Users"
        subtitle="Add and manage developers and testers in your organization"
        action={
          <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
            Add User
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {usage && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <UsageBar label="Users (all roles)" used={usage.usersUsed} max={usage.usersLimit} />
            <UsageBar label="Admins" used={usage.adminsUsed} max={usage.adminsLimit} />
          </Box>
        )}

        <ListToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder="Search by name, email or phone..."
          filters={[
            { key: 'role', value: list.filters.role, onChange: (v) => list.setFilter('role', v), options: ROLE_FILTER_OPTIONS },
            { key: 'status', value: list.filters.status, onChange: (v) => list.setFilter('status', v), options: STATUS_FILTER_OPTIONS },
          ]}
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
            Could not load users.
          </Alert>
        )}

        <Box>
          <UsersTable users={data?.items ?? []} loading={isFetching} togglingId={togglingId} onToggleStatus={handleToggle} />
          <Pagination
            page={list.page}
            pageSize={list.pageSize}
            total={data?.total ?? 0}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
          />
        </Box>
      </Box>

      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </PageContainer>
  );
}