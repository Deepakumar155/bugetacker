'use client';

import Box from '@mui/material/Box';
import SearchBar from '@/components/data-display/SearchBar/SearchBar';
import Select from '@/components/ui/Select/Select';
import type { Plan, TenantStatusFilter } from '../types/tenants.types';

interface TenantFiltersProps {
  search: string;
  onSearchChange: (v: string) => void;
  planId: string;
  onPlanChange: (v: string) => void;
  status: TenantStatusFilter;
  onStatusChange: (v: TenantStatusFilter) => void;
  plans: Plan[];
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

export default function TenantFilters({
  search,
  onSearchChange,
  planId,
  onPlanChange,
  status,
  onStatusChange,
  plans,
}: TenantFiltersProps) {
  const planOptions = [{ value: 'all', label: 'All Plans' }, ...plans.map((p) => ({ value: p.id, label: p.name }))];

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
      <SearchBar value={search} onChange={onSearchChange} placeholder="Search by name, slug, or email..." />
      <Box sx={{ width: 170 }}>
        <Select dense value={planId} onChange={onPlanChange} options={planOptions} />
      </Box>
      <Box sx={{ width: 160 }}>
        <Select dense value={status} onChange={(v) => onStatusChange(v as TenantStatusFilter)} options={STATUS_OPTIONS} />
      </Box>
    </Box>
  );
}