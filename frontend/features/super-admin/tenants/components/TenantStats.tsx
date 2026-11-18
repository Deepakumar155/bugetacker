'use client';

import Box from '@mui/material/Box';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import HighlightOffOutlinedIcon from '@mui/icons-material/HighlightOffOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import StatCard from '@/components/data-display/StatCard/StatCard';
import { useTenantStats } from '../hooks/useTenantStats';

export default function TenantStats() {
  const { data, isLoading } = useTenantStats();
  const show = (n?: number) => (isLoading || n === undefined ? '–' : n);

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
      <StatCard compact label="Total Tenants" value={show(data?.totalTenants)} icon={ApartmentOutlinedIcon} tone="cyan" />
      <StatCard compact label="Active" value={show(data?.activeTenants)} icon={CheckCircleOutlineIcon} tone="green" />
      <StatCard compact label="Inactive" value={show(data?.inactiveTenants)} icon={HighlightOffOutlinedIcon} tone="red" />
      <StatCard compact label="Total Users" value={show(data?.totalUsers)} icon={PeopleOutlinedIcon} tone="purple" />
    </Box>
  );
}