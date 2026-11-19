import Box from '@mui/material/Box';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import ShowChartOutlinedIcon from '@mui/icons-material/ShowChartOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import StatCard from '@/components/data-display/StatCard/StatCard';
import type { TenantStats } from '@/features/super-admin/tenants/types/tenants.types';

interface StatsGridProps {
  stats?: TenantStats;
  loading?: boolean;
}

export default function StatsGrid({ stats, loading = false }: StatsGridProps) {
  const show = (n?: number) => (loading || n === undefined ? '–' : n);

  return (
    <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
      <StatCard label="Total Tenants" value={show(stats?.totalTenants)} icon={ApartmentOutlinedIcon} tone="indigo" />
      <StatCard label="Active Tenants" value={show(stats?.activeTenants)} icon={ShowChartOutlinedIcon} tone="green" />
      <StatCard label="Total Users" value={show(stats?.totalUsers)} icon={PeopleOutlinedIcon} tone="blue" />
      <StatCard label="Inactive Tenants" value={show(stats?.inactiveTenants)} icon={ApartmentOutlinedIcon} tone="amber" />
    </Box>
  );
}