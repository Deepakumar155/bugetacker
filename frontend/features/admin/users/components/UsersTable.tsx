'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import AvatarCell from '@/components/data-display/AvatarCell/AvatarCell';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { formatDate } from '@/lib/utils';
import { ROLE_LABELS, type TenantUser, type UserRole } from '../types/users.types';

const ROLE_TONE: Record<UserRole, 'purple' | 'blue' | 'amber'> = {
  admin: 'purple',
  developer: 'blue',
  tester: 'amber',
};

interface UsersTableProps {
  users: TenantUser[];
  loading: boolean;
  togglingId: string | null;
  onToggleStatus: (user: TenantUser) => void;
}

export default function UsersTable({ users, loading, togglingId, onToggleStatus }: UsersTableProps) {
  const columns = useMemo<Column<TenantUser>[]>(
    () => [
      {
        key: 'user',
        header: 'User',
        width: '30%',
        render: (u) => <AvatarCell name={u.name} subtitle={u.email} />,
      },
      { key: 'role', header: 'Role', render: (u) => <Badge label={ROLE_LABELS[u.role]} tone={ROLE_TONE[u.role]} /> },
      {
        key: 'phone',
        header: 'Phone',
        render: (u) => (
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{u.phone || '-'}</Typography>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (u) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Badge label={u.isActive ? 'Active' : 'Inactive'} tone={u.isActive ? 'green' : 'red'} dot />
            <Switch
              size="small"
              color="success"
              checked={u.isActive}
              disabled={u.role === 'admin' || togglingId === u.id} // admin account-a inga off panna mudiyaadhu
              onChange={() => onToggleStatus(u)}
              slotProps={{ input: { 'aria-label': `Toggle ${u.name} status` } }}
            />
          </Box>
        ),
      },
      { key: 'created', header: 'Added', render: (u) => <Typography sx={{ fontSize: 14 }}>{formatDate(u.createdAt)}</Typography> },
    ],
    [togglingId, onToggleStatus],
  );

  return (
    <DataTable
      columns={columns}
      rows={users}
      getRowId={(u) => u.id}
      loading={loading}
      emptyTitle="No users found"
      emptyDescription="Add developers and testers to your organization."
    />
  );
}