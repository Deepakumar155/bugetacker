'use client';

import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import { PERMISSIONS } from '@/lib/permissions';
import { useTenantPermissions } from '../../auth/hooks/useTenantPermissions';
import { useWorkspaceDashboard } from '../hooks/useWorkspaceDashboard';
import DefectDistributionCard from './DefectDistributionCard';
import ExecutiveHeader from './ExecutiveHeader';
import ExecutiveKpiRow from './ExecutiveKpiRow';
import IssueVelocityChartCard from './IssueVelocityChartCard';
import MyWorkAndApprovalsSection from './MyWorkAndApprovalsSection';
import ProjectHealthProgressCard from './ProjectHealthProgressCard';
import TestPulseCard from './TestPulseCard';

export default function AdminDashboardView() {
  const { user, isAdmin, canAny } = useTenantPermissions();
  const slug = user?.tenantSlug ?? '';

  const [days, setDays] = useState<number>(30);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');

  const queryParams = useMemo(
    () => ({
      days,
      project_id: selectedProjectId !== 'all' ? selectedProjectId : undefined,
    }),
    [days, selectedProjectId],
  );

  const { data, isLoading, isFetching, isError, refetch } = useWorkspaceDashboard(queryParams);

  const canCreateIssue = canAny(PERMISSIONS.issuesCreate);
  const canCreateProject = canAny(PERMISSIONS.projectsCreate);
  const vis = data?.visibility;
  const showIssues = isLoading || Boolean(vis?.issues);
  const showProjects = isLoading || Boolean(vis?.projects);
  const showTests = isLoading || Boolean(vis?.tests);
  const showTimesheets = isLoading || Boolean(vis?.timesheets);

  return (
    <PageContainer>
      <ExecutiveHeader
        firstName={user?.name?.split(' ')[0]}
        tenantName={user?.tenantName}
        roleLabel={user?.role ?? ''}
        isAdmin={isAdmin}
        slug={slug}
        projects={data?.projects ?? []}
        selectedProjectId={selectedProjectId}
        onProjectChange={setSelectedProjectId}
        days={days}
        onDaysChange={setDays}
        onRefresh={() => refetch()}
        isFetching={isFetching}
        canCreateIssue={canCreateIssue}
        canCreateProject={canCreateProject}
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {isError && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </Button>
            }
          >
            Could not load workspace dashboard summary.
          </Alert>
        )}

        <ExecutiveKpiRow data={data} loading={isLoading} slug={slug} days={days} />

        {showIssues && (
          <Box
            sx={{
              display: 'grid',
              gap: 3,
              gridTemplateColumns: { xs: '1fr', lg: '7fr 5fr' },
            }}
          >
            <IssueVelocityChartCard
              trend={data?.issue_trend ?? []}
              days={days}
              loading={isLoading}
            />
            <DefectDistributionCard
              byState={data?.bugs_by_state ?? []}
              byPriority={data?.bugs_by_priority ?? []}
              bySeverity={data?.bugs_by_severity ?? []}
              loading={isLoading}
            />
          </Box>
        )}

        {(showProjects || showTests) && (
          <Box
            sx={{
              display: 'grid',
              gap: 3,
              gridTemplateColumns: {
                xs: '1fr',
                lg: showProjects && showTests ? '7fr 5fr' : '1fr',
              },
            }}
          >
            {showProjects && (
              <ProjectHealthProgressCard
                projects={data?.project_health ?? []}
                slug={slug}
                loading={isLoading}
              />
            )}
            {showTests && (
              <TestPulseCard
                kpis={data?.kpis}
                runs={data?.recent_test_runs ?? []}
                slug={slug}
                loading={isLoading}
              />
            )}
          </Box>
        )}

        <MyWorkAndApprovalsSection
          myIssues={data?.my_assigned_issues ?? []}
          recentIssues={data?.recent_issues ?? []}
          approvals={data?.pending_approvals ?? []}
          pendingTimesheets={data?.kpis?.pending_timesheet_approvals ?? 0}
          loggedHours={data?.kpis?.logged_hours_window ?? 0}
          activityHours={data?.activity_hours ?? []}
          showIssues={showIssues}
          showTimesheets={showTimesheets}
          days={days}
          slug={slug}
          loading={isLoading}
        />
      </Box>
    </PageContainer>
  );
}
