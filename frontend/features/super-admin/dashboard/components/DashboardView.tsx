'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useDashboardOverview } from '../hooks/useDashboardOverview';
import StatsGrid from './StatsGrid';
import TenantsByPlan from './TenantsByPlan';
import QuickActions from './QuickActions';

export default function DashboardView() {
  const { data, isLoading, isError, refetch } = useDashboardOverview();

  return (
    <PageContainer>
      <PageHeader title="Platform Administration" subtitle="Overview of the INAI Bug Tracker platform" />
      <Box sx={{ display: 'grid', gap: 4 }}>
        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load dashboard data.
          </Alert>
        )}
        <StatsGrid stats={data} loading={isLoading} />
        <TenantsByPlan plans={data?.tenantsByPlan ?? []} />
        <QuickActions />
      </Box>
    </PageContainer>
  );
}