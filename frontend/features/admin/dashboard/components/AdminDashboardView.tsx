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
import {ROUTES} from '@/lib/constants'
const STATS = {
openBugs: 47,
  resolvedThisWeek: 19,
};

const BUGS_BY_STATUS = [
  { name: 'New', count: 12 },
  { name: 'In Review', count: 8 },
  { name: 'Assigned', count: 15 },
  { name: 'In Progress', count: 21 },
  { name: 'Ready for Retest', count: 6 },
  { name: 'Closed', count: 62 },
  { name: 'Reopened', count: 3 },
  { name: 'Rejected', count: 4 },
];

export default function AdminDashboardView() {
  const { data: user } = useTenantCurrentUser();
    // limit: 1 -> list venaam, total count mattum
  const { data: projects } = useProjects({ page: 1, limit: 1, search: '', status: 'all' });
  const { data: members } = useUsers({ page: 1, limit: 1, search: '', role: 'all', status: 'all' });
  const slug = user?.tenantSlug ?? '';
  
  return (
    <PageContainer>
      <PageHeader
        title="Admin Dashboard"
        subtitle={user?.tenantName ? `Overview of ${user.tenantName}` : 'Overview of your workspace'}
      />

      <Box sx={{ display: 'grid', gap: 4 }}>
        <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
          <StatCard label="Total Projects" value={projects?.total ?? 0} icon={FolderOpenOutlinedIcon} tone="indigo" />
          <StatCard label="Open Bugs" value={STATS.openBugs} icon={BugReportOutlinedIcon} tone="amber" />
          <StatCard label="Team Members" value={members?.total ?? 0} icon={GroupsOutlinedIcon} tone="blue" />
          <StatCard label="Resolved This Week" value={STATS.resolvedThisWeek} icon={TaskAltOutlinedIcon} tone="green" />
        </Box>

        <Card sx={{ p: 3.5 }}>
          <Typography sx={{ mb: 2.5, fontSize: 18, fontWeight: 600 }}>Bugs by Status</Typography>
          <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
            {BUGS_BY_STATUS.map((s) => (
              <Box
                key={s.name}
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
                <Typography sx={{ fontSize: 15 }}>{s.name}</Typography>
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
        </Card>

        <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
          <ActionCard
            title="Manage Projects"
            description="Create and manage your projects"
            href={tenantRoute(slug, 'projects')}
            icon={FolderOpenOutlinedIcon}
            tone="indigo"
          />
            <ActionCard
            title="Manage Users"
            description="Add developers and testers"
            href={ROUTES.admin.users}
            icon={GroupsOutlinedIcon}
            tone="green"
          />
        </Box>
      </Box>
    </PageContainer>
  );
}