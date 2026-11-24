'use client';

import { useState, useMemo } from 'react';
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
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useUsers } from '../hooks/useUsers';
import { useTenantUsage } from '../hooks/useTenantUsage';
import { useToggleUserStatus } from '../hooks/useToggleUserStatus';
import { useRoles } from '@/features/admin/roles/hooks/useRoles';
import type { TenantUser, UserRoleFilter, UserStatusFilter } from '../types/users.types';
import UsersTable from './UsersTable';
import CreateUserModal from './CreateUserModal';
import EditUserModal from './EditUserModal';
import ResetPasswordModal from './ResetPasswordModal';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export default function UsersView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreateUsers = canAny(PERMISSIONS.usersCreate);
  const canManageUsers = canAny(PERMISSIONS.usersManage);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<TenantUser | null>(null);
  const [resetUser, setResetUser] = useState<TenantUser | null>(null);
  const list = usePagedList({ role: 'all', status: 'all' });

  const { data: usage } = useTenantUsage();
  const { data: roles = [] } = useRoles();
  const roleFilterOptions = useMemo(() => [
    { value: 'all', label: 'All Roles' },
    ...roles.map((r) => ({ value: r.role_name.toLowerCase(), label: r.role_name })),
  ], [roles]);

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
        title="User Management"
        subtitle="Add, edit, and manage users across your organisation"
        action={
          canCreateUsers ? (
            <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
              Add User
            </Button>
          ) : undefined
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
            { key: 'role', value: list.filters.role, onChange: (v) => list.setFilter('role', v), options: roleFilterOptions },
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
          <UsersTable
            users={data?.items ?? []}
            loading={isFetching}
            togglingId={togglingId}
            canManage={canManageUsers}
            onToggleStatus={handleToggle}
            onEdit={(u) => setEditingUser(u)}
            onResetPassword={(u) => setResetUser(u)}
          />
          <Pagination
            page={list.page}
            pageSize={list.pageSize}
            total={data?.total ?? 0}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
          />
        </Box>
      </Box>

      {canCreateUsers && <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} />}
      {canManageUsers && <EditUserModal user={editingUser} open={Boolean(editingUser)} onClose={() => setEditingUser(null)} />}
      {canManageUsers && <ResetPasswordModal user={resetUser} open={Boolean(resetUser)} onClose={() => setResetUser(null)} />}
    </PageContainer>
  );
}
