'use client';

import Box from '@mui/material/Box';
import SearchBar from '@/components/data-display/SearchBar/SearchBar';
import Select from '@/components/ui/Select/Select';
import type { Tenant } from '@/features/super-admin/tenants/types/tenants.types';
import type { DemoUserStatusFilter } from '../types/demo-users.types';

interface DemoUserFiltersProps {
  search: string;
  onSearchChange: (v: string) => void;
  tenantId: string;
  onTenantChange: (v: string) => void;
  status: DemoUserStatusFilter;
  onStatusChange: (v: DemoUserStatusFilter) => void;
  tenants: Tenant[];
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'inactive', label: 'Inactive' },
];

export default function DemoUserFilters({
  search,
  onSearchChange,
  tenantId,
  onTenantChange,
  status,
  onStatusChange,
  tenants,
}: DemoUserFiltersProps) {
  const tenantOptions = [
    { value: 'all', label: 'All Tenants' },
    ...tenants.map((t) => ({ value: t.id, label: t.name })),
  ];

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
      <SearchBar value={search} onChange={onSearchChange} placeholder="Search by name, email, tenant, or note..." />
      <Box sx={{ width: 200 }}>
        <Select dense value={tenantId} onChange={onTenantChange} options={tenantOptions} />
      </Box>
      <Box sx={{ width: 160 }}>
        <Select dense value={status} onChange={(v) => onStatusChange(v as DemoUserStatusFilter)} options={STATUS_OPTIONS} />
      </Box>
    </Box>
  );
}
