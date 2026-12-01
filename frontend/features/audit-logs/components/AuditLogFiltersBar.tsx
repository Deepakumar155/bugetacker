'use client';

import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import type { AuditLogMode } from '../types/audit-logs.types';

interface TenantOption {
  id: string;
  name: string;
}

interface Props {
  mode: AuditLogMode;
  search: string;
  scope: string;
  tenantId: string;
  category: string;
  severity: string;
  status: string;
  dateFrom: string;
  dateTo: string;
  tenants?: TenantOption[];
  onChange: (patch: Record<string, string>) => void;
}

const CATEGORIES = [
  { value: 'all', label: 'All Categories' },
  { value: 'auth', label: 'Authentication' },
  { value: 'iam', label: 'Users, Roles & Teams' },
  { value: 'tenant_lifecycle', label: 'Tenant Lifecycle' },
  { value: 'billing', label: 'Plans & Billing' },
  { value: 'configuration', label: 'Configuration' },
  { value: 'workspace', label: 'Workspace & Projects' },
  { value: 'security', label: 'Security' },
];

export default function AuditLogFiltersBar({
  mode,
  search,
  scope,
  tenantId,
  category,
  severity,
  status,
  dateFrom,
  dateTo,
  tenants = [],
  onChange,
}: Props) {
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 1.5,
        }}
      >
        <TextField
          size="small"
          label="Search actor, action, entity, IP"
          value={search}
          onChange={(e) => onChange({ search: e.target.value })}
        />

        {mode === 'platform' && (
          <TextField
            select
            size="small"
            label="Scope"
            value={scope}
            onChange={(e) => onChange({ scope: e.target.value })}
          >
            <MenuItem value="all">All Scopes</MenuItem>
            <MenuItem value="platform">Platform</MenuItem>
            <MenuItem value="tenant">Tenant</MenuItem>
          </TextField>
        )}

        {mode === 'platform' && (
          <TextField
            select
            size="small"
            label="Tenant"
            value={tenantId}
            onChange={(e) => onChange({ tenantId: e.target.value })}
          >
            <MenuItem value="all">All Tenants</MenuItem>
            {tenants.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.name}
              </MenuItem>
            ))}
          </TextField>
        )}

        <TextField
          select
          size="small"
          label="Category"
          value={category}
          onChange={(e) => onChange({ category: e.target.value })}
        >
          {CATEGORIES.map((c) => (
            <MenuItem key={c.value} value={c.value}>
              {c.label}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          size="small"
          label="Severity"
          value={severity}
          onChange={(e) => onChange({ severity: e.target.value })}
        >
          <MenuItem value="all">All Severities</MenuItem>
          <MenuItem value="info">Info</MenuItem>
          <MenuItem value="warning">Warning</MenuItem>
          <MenuItem value="critical">Critical</MenuItem>
        </TextField>

        <TextField
          select
          size="small"
          label="Status"
          value={status}
          onChange={(e) => onChange({ status: e.target.value })}
        >
          <MenuItem value="all">All Statuses</MenuItem>
          <MenuItem value="success">Success</MenuItem>
          <MenuItem value="failure">Failure</MenuItem>
        </TextField>

        <TextField
          size="small"
          type="date"
          label="From Date"
          slotProps={{ inputLabel: { shrink: true } }}
          value={dateFrom}
          onChange={(e) => onChange({ dateFrom: e.target.value })}
        />

        <TextField
          size="small"
          type="date"
          label="To Date"
          slotProps={{ inputLabel: { shrink: true } }}
          value={dateTo}
          onChange={(e) => onChange({ dateTo: e.target.value })}
        />
      </Box>
    </Paper>
  );
}
