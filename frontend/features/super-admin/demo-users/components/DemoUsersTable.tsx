'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MoreTimeOutlinedIcon from '@mui/icons-material/MoreTimeOutlined';
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined';
import TimerOffOutlinedIcon from '@mui/icons-material/TimerOffOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import type { DemoUser, DemoUserStatus } from '../types/demo-users.types';
import { formatExpiryDateTime, formatRemainingDuration } from '../utils/format-expiry';

const STATUS_BADGE: Record<DemoUserStatus, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  active: { label: 'Active', tone: 'green' },
  expired: { label: 'Expired', tone: 'amber' },
  inactive: { label: 'Inactive', tone: 'red' },
};

interface DemoUsersTableProps {
  demoUsers: DemoUser[];
  loading: boolean;
  togglingId: string | null;
  onToggleStatus: (user: DemoUser) => void;
  onExtend: (user: DemoUser) => void;
  onEdit: (user: DemoUser) => void;
  onResetPassword: (user: DemoUser) => void;
  onExpireNow: (user: DemoUser) => void;
  onDelete: (user: DemoUser) => void;
  onCopyEmail: (user: DemoUser) => void;
}

export default function DemoUsersTable({
  demoUsers,
  loading,
  togglingId,
  onToggleStatus,
  onExtend,
  onEdit,
  onResetPassword,
  onExpireNow,
  onDelete,
  onCopyEmail,
}: DemoUsersTableProps) {
  const columns = useMemo<Column<DemoUser>[]>(
    () => [
      {
        key: 'user',
        header: 'Demo User',
        width: '24%',
        render: (u) => (
          <Box>
            <Typography noWrap sx={{ maxWidth: 230, fontSize: 14, fontWeight: 600 }}>
              {u.name}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography noWrap title={u.email} sx={{ maxWidth: 200, fontSize: 12.5, color: 'text.secondary' }}>
                {u.email}
              </Typography>
              <Tooltip title="Copy login email">
                <IconButton size="small" onClick={() => onCopyEmail(u)} sx={{ p: 0.25, color: 'text.secondary' }}>
                  <ContentCopyOutlinedIcon sx={{ fontSize: 14 }} />
                </IconButton>
              </Tooltip>
            </Box>
            {u.notes && (
              <Typography noWrap title={u.notes} sx={{ maxWidth: 230, fontSize: 11.5, color: 'text.secondary' }}>
                {u.notes}
              </Typography>
            )}
          </Box>
        ),
      },
      {
        key: 'tenant',
        header: 'Tenant Workspace',
        render: (u) => (
          <Box>
            <Typography noWrap sx={{ maxWidth: 180, fontSize: 14, fontWeight: 500 }}>
              {u.tenantName}
            </Typography>
            <Typography noWrap sx={{ maxWidth: 180, fontSize: 12, color: 'text.secondary', fontFamily: 'monospace' }}>
              {u.tenantSlug}
            </Typography>
          </Box>
        ),
      },
      {
        key: 'role',
        header: 'Role',
        render: (u) => <Badge label={u.roleName} tone="purple" />,
      },
      {
        key: 'status',
        header: 'Status',
        render: (u) => {
          const badge = STATUS_BADGE[u.status];
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Badge label={badge.label} tone={badge.tone} dot />
              <Switch
                size="small"
                color="success"
                checked={u.isActive}
                disabled={togglingId === u.id}
                onChange={() => onToggleStatus(u)}
                slotProps={{ input: { 'aria-label': `Toggle ${u.email} active status` } }}
              />
            </Box>
          );
        },
      },
      {
        key: 'expiry',
        header: 'Expiry',
        render: (u) => (
          <Box>
            <Typography
              sx={{
                fontSize: 13.5,
                fontWeight: 600,
                color: u.status === 'expired' ? 'warning.main' : u.status === 'inactive' ? 'text.secondary' : 'text.primary',
              }}
            >
              {formatRemainingDuration(u.remainingSeconds)}
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {formatExpiryDateTime(u.demoExpiresAt)}
            </Typography>
          </Box>
        ),
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (u) => (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Tooltip title="Extend expiry duration">
              <IconButton size="small" onClick={() => onExtend(u)} sx={{ color: 'primary.main' }}>
                <MoreTimeOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Reset demo password">
              <IconButton size="small" onClick={() => onResetPassword(u)} sx={{ color: 'text.secondary' }}>
                <VpnKeyOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Edit demo user">
              <IconButton size="small" onClick={() => onEdit(u)} sx={{ color: 'text.secondary' }}>
                <EditOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            {u.status === 'active' && (
              <Tooltip title="Expire immediately">
                <IconButton size="small" onClick={() => onExpireNow(u)} sx={{ color: 'warning.main' }}>
                  <TimerOffOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="Delete demo user">
              <IconButton size="small" onClick={() => onDelete(u)} sx={{ color: 'error.main' }}>
                <DeleteOutlineOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        ),
      },
    ],
    [togglingId, onToggleStatus, onExtend, onEdit, onResetPassword, onExpireNow, onDelete, onCopyEmail],
  );

  return (
    <DataTable
      columns={columns}
      rows={demoUsers}
      getRowId={(u) => u.id}
      loading={loading}
      emptyTitle="No demo logins found"
      emptyDescription="Create a demo login with an expiry duration to share temporary workspace access."
    />
  );
}
