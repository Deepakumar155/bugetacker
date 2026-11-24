'use client';

import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LockResetIcon from '@mui/icons-material/LockReset';
import AvatarCell from '@/components/data-display/AvatarCell/AvatarCell';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { formatDate } from '@/lib/utils';
import { type TenantUser, type UserRole } from '../types/users.types';

const ROLE_TONE: Record<string, 'purple' | 'blue' | 'amber' | 'green'> = {
  admin: 'purple',
  tenant_admin: 'purple',
  developer: 'blue',
  tester: 'amber',
};

interface UsersTableProps {
  users: TenantUser[];
  loading: boolean;
  togglingId: string | null;
  canManage?: boolean;
  onToggleStatus: (user: TenantUser) => void;
  onEdit: (user: TenantUser) => void;
  onResetPassword: (user: TenantUser) => void;
}

function ActionMenu({ user, onEdit, onResetPassword }: { user: TenantUser; onEdit: (u: TenantUser) => void; onResetPassword: (u: TenantUser) => void }) {
  const [anchor, setAnchor] = useState<null | HTMLElement>(null);
  return (
    <>
      <IconButton size="small" onClick={(e) => setAnchor(e.currentTarget)}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 180 } } }}>
        <MenuItem onClick={() => { onEdit(user); setAnchor(null); }}>
          <ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>
          <Typography sx={{ fontSize: 13 }}>Edit Profile</Typography>
        </MenuItem>
        <MenuItem onClick={() => { onResetPassword(user); setAnchor(null); }}>
          <ListItemIcon><LockResetIcon fontSize="small" /></ListItemIcon>
          <Typography sx={{ fontSize: 13 }}>Reset Password</Typography>
        </MenuItem>
      </Menu>
    </>
  );
}

export default function UsersTable({ users, loading, togglingId, canManage = true, onToggleStatus, onEdit, onResetPassword }: UsersTableProps) {
  const columns = useMemo<Column<TenantUser>[]>(
    () => {
      const cols: Column<TenantUser>[] = [
        {
          key: 'user',
          header: 'User',
          width: '28%',
          render: (u) => <AvatarCell name={u.name} subtitle={u.email} />,
        },
        {
          key: 'role',
          header: 'Role',
          render: (u) => {
            const tone = ROLE_TONE[u.role.toLowerCase()] ?? 'blue';
            const label = u.role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            return <Badge label={label} tone={tone} />;
          },
        },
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
              {canManage && (
                <Switch
                  size="small"
                  color="success"
                  checked={u.isActive}
                  disabled={u.role === 'admin' || togglingId === u.id}
                  onChange={() => onToggleStatus(u)}
                  slotProps={{ input: { 'aria-label': `Toggle ${u.name} status` } }}
                />
              )}
            </Box>
          ),
        },
        { key: 'created', header: 'Added', render: (u) => <Typography sx={{ fontSize: 14 }}>{formatDate(u.createdAt)}</Typography> },
      ];
      if (canManage) {
        cols.push({
          key: 'actions',
          header: '',
          align: 'right' as const,
          render: (u) => <ActionMenu user={u} onEdit={onEdit} onResetPassword={onResetPassword} />,
        });
      }
      return cols;
    },
    [togglingId, canManage, onToggleStatus, onEdit, onResetPassword],
  );

  return (
    <DataTable
      columns={columns}
      rows={users}
      getRowId={(u) => u.id}
      loading={loading}
      emptyTitle="No users found"
      emptyDescription="Add developers and testers to your organisation."
    />
  );
}
