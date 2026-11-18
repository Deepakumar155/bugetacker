'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { formatDate } from '@/lib/utils';
import type { Tenant } from '../types/tenants.types';

interface TenantsTableProps {
  tenants: Tenant[];
  loading: boolean;
  togglingId: string | null;
  onToggleStatus: (tenant: Tenant) => void;
  onEdit: (tenant: Tenant) => void;
  onResetPassword: (tenant: Tenant) => void;
}

export default function TenantsTable({
  tenants,
  loading,
  togglingId,
  onToggleStatus,
  onEdit,
  onResetPassword,
}: TenantsTableProps) {
  const columns = useMemo<Column<Tenant>[]>(
    () => [
      {
        key: 'tenant',
        header: 'Tenant',
        width: '24%',
        render: (t) => (
          <Box>
            <Typography noWrap sx={{ maxWidth: 240, fontSize: 14, fontWeight: 600 }}>
              {t.name}
            </Typography>
            <Typography noWrap sx={{ maxWidth: 240, fontSize: 12, color: 'text.secondary', fontFamily: 'monospace' }}>
              {t.slug}
            </Typography>
          </Box>
        ),
      },
      { key: 'plan', header: 'Plan', render: (t) => <Badge label={t.planName} tone="purple" /> },
      {
        key: 'users',
        header: 'Users / Max',
        render: (t) => (
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>
              {t.usersCount}
            </Box>{' '}
            / {t.maxUsers}
          </Typography>
        ),
      },
      {
        key: 'email',
        header: 'Admin Email',
        render: (t) => (
          <Typography noWrap title={t.adminEmail} sx={{ maxWidth: 220, fontSize: 14 }}>
            {t.adminEmail}
          </Typography>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (t) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Badge label={t.isActive ? 'Active' : 'Inactive'} tone={t.isActive ? 'green' : 'red'} dot />
            <Switch
              size="small"
              color="success"
              checked={t.isActive}
              disabled={togglingId === t.id}
              onChange={() => onToggleStatus(t)}
              slotProps={{ input: { 'aria-label': `Toggle ${t.name} status` } }}
            />
          </Box>
        ),
      },
      {
        key: 'created',
        header: 'Created',
        render: (t) => <Typography sx={{ fontSize: 14 }}>{formatDate(t.createdAt)}</Typography>,
      },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (t) => (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Tooltip title="Reset password">
              <IconButton size="small" onClick={() => onResetPassword(t)} sx={{ color: 'text.secondary' }}>
                <VpnKeyOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Edit tenant">
              <IconButton size="small" onClick={() => onEdit(t)} sx={{ color: 'text.secondary' }}>
                <EditOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        ),
      },
    ],
    [togglingId, onToggleStatus, onEdit, onResetPassword],
  );

  return (
    <DataTable
      columns={columns}
      rows={tenants}
      getRowId={(t) => t.id}
      loading={loading}
      emptyTitle="No tenants found"
      emptyDescription="Try changing your search or filters."
    />
  );
}