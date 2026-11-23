'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import StatCard from '@/components/data-display/StatCard/StatCard';
import ActionCard from '@/components/ui/ActionCard/ActionCard';
import Card from '@/components/ui/Card/Card';
import { tenantRoute } from '@/lib/tenant-path';
import { useTenantCurrentUser } from '../../auth/hooks/useTenantCurrentUser';
import { overlay } from '@/lib/ui-colors';
import { useProjects } from '../../projects/hooks/useProjects';
import { useUsers } from '../../users/hooks/useUsers';
import { useAnalyticsOverview } from '@/features/admin/analytics/hooks/useAnalytics';

export default function AdminDashboardView() {
  const { data: user } = useTenantCurrentUser();
  const slug = user?.tenantSlug ?? '';

  const { data: projects } = useProjects({ page: 1, limit: 1, search: '', status: 'all' });
  const { data: members } = useUsers({ page: 1, limit: 1, search: '', role: 'all', status: 'all' });
  const { data: analytics, isLoading: isAnalyticsLoading } = useAnalyticsOverview({ days: 30 });

  const kpis = analytics?.kpis;
  const openBugs = kpis?.open_issues ?? 0;
  const resolvedCount = kpis?.closed_issues ?? 0;
  const bugsByStatus = analytics?.bugs_by_state ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Admin Dashboard"
        subtitle={user?.tenantName ? `Overview of ${user.tenantName}` : 'Overview of your workspace'}
      />

      <Box sx={{ display: 'grid', gap: 4 }}>
        <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
          <StatCard label="Total Projects" value={projects?.total ?? 0} icon={FolderOpenOutlinedIcon} tone="indigo" />
          <StatCard label="Open Bugs" value={openBugs} icon={BugReportOutlinedIcon} tone="amber" />
          <StatCard label="Team Members" value={members?.total ?? 0} icon={GroupsOutlinedIcon} tone="blue" />
          <StatCard label="Resolved Bugs" value={resolvedCount} icon={TaskAltOutlinedIcon} tone="green" />
        </Box>

        <Card sx={{ p: 3.5 }}>
          <Typography sx={{ mb: 2.5, fontSize: 18, fontWeight: 600 }}>Bugs by Status</Typography>
          {bugsByStatus.length === 0 ? (
            <Typography sx={{ fontSize: 14, color: 'text.secondary', py: 2 }}>
              {isAnalyticsLoading ? 'Loading bug metrics...' : 'No issues tracked yet in this workspace.'}
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
              {bugsByStatus.map((s) => (
                <Box
                  key={s.state}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: 2.25,
                    py: 1.5,
                    borderRadius: '10px',
                    bgcolor: (t) => overlay(t, 0.04),
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography sx={{ fontSize: 15 }}>{s.state}</Typography>
                  <Box
                    sx={{
                      minWidth: 30,
                      height: 30,
                      px: 0.75,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: '15px',
                      fontSize: 13,
                      fontWeight: 600,
                      color: (t) => t.palette.accent,
                      bgcolor: alpha('#6366F1', 0.2),
                    }}
                  >
                    {s.count}
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>

        <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
          <ActionCard
            title="Projects"
            description="Create and manage your projects"
            href={tenantRoute(slug, 'projects')}
            icon={FolderOpenOutlinedIcon}
            tone="indigo"
          />
          <ActionCard
            title="Issues & Bugs"
            description="Track, assign, and transition defects"
            href={tenantRoute(slug, 'issues')}
            icon={BugReportOutlinedIcon}
            tone="amber"
          />
          <ActionCard
            title="Test Management"
            description="Suites, test cases, and test runs"
            href={tenantRoute(slug, 'test-management')}
            icon={TaskAltOutlinedIcon}
            tone="green"
          />
          <ActionCard
            title="Team Members"
            description="Add developers, QA testers, and leads"
            href={tenantRoute(slug, 'users')}
            icon={GroupsOutlinedIcon}
            tone="blue"
          />
        </Box>
      </Box>
    </PageContainer>
  );
}
