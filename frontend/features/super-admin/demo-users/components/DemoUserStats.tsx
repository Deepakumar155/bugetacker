'use client';

import Box from '@mui/material/Box';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import HourglassDisabledOutlinedIcon from '@mui/icons-material/HourglassDisabledOutlined';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import StatCard from '@/components/data-display/StatCard/StatCard';
import { useDemoUserStats } from '../hooks/useDemoUsers';

export default function DemoUserStats() {
  const { data, isLoading } = useDemoUserStats();
  const show = (n?: number) => (isLoading || n === undefined ? '–' : n);

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
      <StatCard compact label="Total Demo Logins" value={show(data?.totalDemoUsers)} icon={TimerOutlinedIcon} tone="cyan" />
      <StatCard compact label="Active" value={show(data?.activeDemoUsers)} icon={CheckCircleOutlinedIcon} tone="green" />
      <StatCard compact label="Expired" value={show(data?.expiredDemoUsers)} icon={HourglassDisabledOutlinedIcon} tone="amber" />
      <StatCard compact label="Inactive / Revoked" value={show(data?.inactiveDemoUsers)} icon={BlockOutlinedIcon} tone="red" />
    </Box>
  );
}
