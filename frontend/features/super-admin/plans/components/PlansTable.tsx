'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { overlay } from '@/lib/ui-colors';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { PLAN_MODULES, getModuleShortName } from '@/config/plan-modules';
import { formatINR } from '@/lib/utils';
import type { PlanItem } from '../types/plan.types';

interface PlansTableProps {
  plans: PlanItem[];
  loading: boolean;
  togglingId: string | null;
  onToggleStatus: (plan: PlanItem) => void;
  onEdit: (plan: PlanItem) => void;
}

export default function PlansTable({ plans, loading, togglingId, onToggleStatus, onEdit }: PlansTableProps) {
  const columns = useMemo<Column<PlanItem>[]>(
    () => [
      {
        key: 'plan',
        header: 'Plan & Code',
        width: '24%',
        render: (p) => (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography noWrap sx={{ maxWidth: 180, fontSize: 15, fontWeight: 600 }}>
                {p.name}
              </Typography>
              {p.isPopular && <Badge label="Popular" tone="blue" />}
              {p.isCustom && <Badge label="Custom" tone="amber" />}
            </Box>
            <Box
              component="span"
              sx={{
                display: 'inline-block',
                mt: 0.75,
                px: 1,
                py: 0.25,
                borderRadius: '6px',
                fontSize: 12,
                fontFamily: 'monospace',
                color: 'text.secondary',
                bgcolor: (t) => overlay(t, 0.06),
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              {p.code}
            </Box>
          </Box>
        ),
      },
      {
        key: 'pricing',
        header: 'Pricing',
        render: (p) => (
          <Box>
            <Typography sx={{ fontSize: 14 }}>
              <Box component="span" sx={{ fontWeight: 700, fontSize: 15 }}>
                {formatINR(p.pricePerEmployee)}
              </Box>{' '}
              <Box component="span" sx={{ color: 'text.secondary' }}>
                / emp / mo
              </Box>
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              Base: {formatINR(p.basePriceMonthly)}/mo · {formatINR(p.basePriceYearly)}/yr
            </Typography>
          </Box>
        ),
      },
      {
        key: 'limits',
        header: 'Limits & Trial',
        render: (p) => (
          <Box>
            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{p.maxEmployees} max emp</Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {p.trialDays > 0 ? `${p.trialDays} days trial` : 'No free trial'}
            </Typography>
          </Box>
        ),
      },
      {
        key: 'entitlements',
        header: 'Entitlements',
        render: (p) => {
          const isFull = p.modules.length === PLAN_MODULES.length;
          const names = p.modules.map(getModuleShortName);
          const extra = names.length - 2;
          return (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {isFull ? (
                  <Badge label="Full Suite" tone="purple" />
                ) : (
                  <>
                    <Badge label={names.slice(0, 2).join(', ')} tone="blue" />
                    {extra > 0 && (
                      <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>
                        +{extra}
                      </Typography>
                    )}
                  </>
                )}
              </Box>
              <Typography sx={{ mt: 0.5, fontSize: 12, color: 'text.secondary' }}>
                {p.modules.length} {p.modules.length === 1 ? 'module' : 'modules'} active
              </Typography>
            </Box>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (p) => (
          <Box>
            <Badge label={p.isActive ? 'Active' : 'Inactive'} tone={p.isActive ? 'green' : 'red'} dot />
            <Typography sx={{ mt: 0.5, fontSize: 12, color: 'text.secondary' }}>
              {p.tenantsCount} {p.tenantsCount === 1 ? 'tenant' : 'tenants'}
            </Typography>
          </Box>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (p) => (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
            <Switch
              size="small"
              color="success"
              checked={p.isActive}
              disabled={togglingId === p.id}
              onChange={() => onToggleStatus(p)}
              slotProps={{ input: { 'aria-label': `Toggle ${p.name} status` } }}
            />
            <Tooltip title="Edit plan">
              <IconButton size="small" onClick={() => onEdit(p)} sx={{ color: 'text.secondary' }}>
                <EditOutlinedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Box>
        ),
      },
    ],
    [togglingId, onToggleStatus, onEdit],
  );

  return (
    <DataTable
      columns={columns}
      rows={plans}
      getRowId={(p) => p.id}
      loading={loading}
      emptyTitle="No plans yet"
      emptyDescription="Create your first plan to get started."
    />
  );
}