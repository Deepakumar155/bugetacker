'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Avatar,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  Link as MuiLink,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getProjectMilestones, getProjectModules, getProjectSprints } from '@/api/projects.api';
import { useIssues } from '@/features/admin/issues/hooks/useIssues';
import type { Issue } from '@/features/admin/issues/types/issues.types';
import { useTestCases } from '@/features/admin/test-management/hooks/useTestCases';
import type { TestCase } from '@/features/admin/test-management/types/test-management.types';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useUsers } from '@/features/admin/users/hooks/useUsers';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import { getInitials } from '@/lib/utils';
import { useProject } from '../hooks/useProject';
import { useProjectMetaOptions } from '../hooks/useProjectMetaOptions';
import type { Milestone, ProjectMetaOption, ProjectModule, Sprint } from '../types/projects.types';
import {
  formatShortDate,
  HealthPill,
  isWaterfallMethodology,
  MethodologyPill,
  PriorityPill,
  ProjectMonogram,
  StatusPill,
} from '../utils/project-ui';
import EditProjectModal from './EditProjectModal';
import ProjectBudgetTab from './detail/ProjectBudgetTab';
import ProjectModulesTab from './detail/ProjectModulesTab';
import ProjectOverviewTab from './detail/ProjectOverviewTab';
import ProjectSprintsTab from './detail/ProjectSprintsTab';
import ProjectTeamTab from './detail/ProjectTeamTab';

const EMPTY_USERS: TenantUser[] = [];
const EMPTY_SPRINTS: Sprint[] = [];
const EMPTY_MILESTONES: Milestone[] = [];
const EMPTY_MODULES: ProjectModule[] = [];
const EMPTY_ISSUES: Issue[] = [];
const EMPTY_TEST_CASES: TestCase[] = [];
const EMPTY_STATUSES: ProjectMetaOption[] = [];

type DetailTab = 'overview' | 'iterations' | 'modules' | 'team' | 'budget';

export default function ProjectDetailView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useParams<{ tenantPath: string; projectId: string }>();
  const tenantPath = params?.tenantPath ?? '';
  const projectId = params?.projectId ?? '';
  const projectsListHref = tenantPath ? `/${tenantPath}/projects` : '/projects';

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [selectedIterationId, setSelectedIterationId] = useState<string | null>(null);
  const [selectedIterationLabel, setSelectedIterationLabel] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const { canAny } = useTenantPermissions();
  const canManageProject = canAny(PERMISSIONS.projectsManage);
  const canEditProject = canManageProject;
  const canViewUsers = canAny(PERMISSIONS.usersView);
  const canViewIssues = canAny(PERMISSIONS.issuesView);
  const canViewTestCases = canAny(PERMISSIONS.testCasesView);

  const { data: project, isLoading: loadingProject, isError } = useProject(projectId || null);
  const { data: metaOptions } = useProjectMetaOptions();
  const isWaterfall = isWaterfallMethodology(project?.methodology_name);

  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'all' },
    { enabled: Boolean(projectId) && canViewUsers },
  );

  const { data: sprintsData } = useQuery({
    queryKey: ['projects', projectId, 'sprints'],
    queryFn: async () => (await getProjectSprints(projectId)) as unknown as Sprint[],
    enabled: Boolean(projectId) && Boolean(project) && !isWaterfall,
  });

  const { data: milestonesData } = useQuery({
    queryKey: ['projects', projectId, 'milestones'],
    queryFn: async () => (await getProjectMilestones(projectId)) as unknown as Milestone[],
    enabled: Boolean(projectId) && Boolean(project) && isWaterfall,
  });

  const { data: modulesData } = useQuery({
    queryKey: ['projects', projectId, 'modules'],
    queryFn: async () => (await getProjectModules(projectId)) as unknown as ProjectModule[],
    enabled: Boolean(projectId),
  });

  const { data: issuesData } = useIssues(
    { page: 1, limit: 100, search: '', project_id: projectId },
    { enabled: Boolean(projectId) && canViewIssues },
  );

  const { data: testCasesData } = useTestCases(
    { project_id: projectId, limit: 100 },
    { enabled: Boolean(projectId) && canViewTestCases },
  );

  const allUsers = usersData?.items ?? EMPTY_USERS;
  const sprints = sprintsData ?? EMPTY_SPRINTS;
  const milestones = milestonesData ?? EMPTY_MILESTONES;
  const modules = modulesData ?? EMPTY_MODULES;
  const issues = issuesData?.items ?? EMPTY_ISSUES;
  const testCases = (testCasesData?.items as TestCase[] | undefined) ?? EMPTY_TEST_CASES;
  const statuses = metaOptions?.statuses ?? EMPTY_STATUSES;

  const directoryUsers = useMemo<TenantUser[]>(() => {
    if (allUsers.length > 0) return allUsers;
    return (metaOptions?.users ?? []).map((u) => ({
      id: u.id,
      firstName: u.name.split(' ')[0] ?? u.name,
      lastName: u.name.split(' ').slice(1).join(' '),
      name: u.name,
      email: u.email ?? '',
      role: 'Member',
      isActive: true,
      createdAt: '',
    }));
  }, [allUsers, metaOptions?.users]);

  const members = useMemo(() => {
    const idSet = new Set(project?.team_member_ids ?? []);
    return directoryUsers.filter((u) => idSet.has(u.id));
  }, [directoryUsers, project?.team_member_ids]);

  const handleTabChange = (_: React.SyntheticEvent, nextTab: DetailTab) => {
    setActiveTab(nextTab);
    if (nextTab !== 'iterations') {
      setSelectedIterationId(null);
      setSelectedIterationLabel(null);
    }
  };

  const handleSelectIteration = (id: string | null, label: string | null) => {
    setSelectedIterationId(id);
    setSelectedIterationLabel(label);
  };

  if (loadingProject) {
    return (
      <Stack spacing={2.5} sx={{ p: { xs: 2, md: 3 } }}>
        <Skeleton variant="text" width={220} height={32} />
        <Skeleton variant="rounded" height={156} sx={{ borderRadius: '14px' }} />
        <Skeleton variant="rounded" height={44} sx={{ borderRadius: '10px' }} />
        <Skeleton variant="rounded" height={280} sx={{ borderRadius: '14px' }} />
      </Stack>
    );
  }

  if (isError || !project) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Paper
          variant="outlined"
          sx={{ p: 4, borderRadius: '14px', textAlign: 'center', borderColor: 'divider' }}
        >
          <Typography sx={{ fontSize: 18, fontWeight: 700, mb: 1 }}>
            Project not found
          </Typography>
          <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 2.5 }}>
            Unable to load details for this project, or you may no longer have access.
          </Typography>
          <Button
            variant="contained"
            startIcon={<ArrowBackIcon />}
            onClick={() => router.push(projectsListHref)}
            sx={{ bgcolor: '#5B45F5', '&:hover': { bgcolor: '#4B36E0' }, textTransform: 'none' }}
          >
            Back to Projects
          </Button>
        </Paper>
      </Box>
    );
  }

  const displayMemberCount = Math.max(members.length, project.membersCount ?? 0);
  const iterationCount = isWaterfall ? milestones.length : sprints.length;

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        <Breadcrumbs
          separator={<NavigateNextIcon fontSize="small" />}
          aria-label="project breadcrumb"
          sx={{ fontSize: 13 }}
        >
          <MuiLink
            component="button"
            underline="hover"
            color="text.secondary"
            onClick={() => router.push(projectsListHref)}
            sx={{ fontSize: 13, fontWeight: 500 }}
          >
            Projects
          </MuiLink>
          {selectedIterationLabel ? (
            <MuiLink
              component="button"
              underline="hover"
              color="text.secondary"
              onClick={() => handleSelectIteration(null, null)}
              sx={{ fontSize: 13, fontWeight: 500 }}
            >
              {project.name}
            </MuiLink>
          ) : (
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }}>
              {project.name}
            </Typography>
          )}
          {selectedIterationLabel && (
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }}>
              {selectedIterationLabel}
            </Typography>
          )}
        </Breadcrumbs>

        <Button
          size="small"
          startIcon={<ArrowBackIcon fontSize="small" />}
          onClick={() => router.push(projectsListHref)}
          sx={{ textTransform: 'none', fontWeight: 600, color: '#5B45F5' }}
        >
          Back to Projects
        </Button>
      </Box>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px', borderColor: 'divider' }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: { xs: 'flex-start', md: 'center' },
            justifyContent: 'space-between',
            flexDirection: { xs: 'column', md: 'row' },
            gap: 2,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, minWidth: 0 }}>
            <ProjectMonogram name={project.name} size={52} />
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Typography component="h1" sx={{ fontSize: 22, fontWeight: 700 }}>
                  {project.name}
                </Typography>
                {(project.project_code || project.key) && (
                  <Chip
                    size="small"
                    label={project.project_code || project.key}
                    variant="outlined"
                    sx={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 600 }}
                  />
                )}
                <MethodologyPill name={project.methodology_name} />
                <StatusPill name={project.status_name} fallback={project.status} />
                <PriorityPill name={project.priority_name} />
                {project.project_type_name && (
                  <Chip size="small" label={project.project_type_name} variant="outlined" sx={{ fontSize: 11.5 }} />
                )}
                <HealthPill name={project.health_status} />
              </Stack>

              {project.description && (
                <Typography sx={{ mt: 1, fontSize: 13.5, color: 'text.secondary' }}>
                  {project.description}
                </Typography>
              )}

              <Stack
                direction="row"
                spacing={2.5}
                useFlexGap
                sx={{ mt: 1.5, alignItems: 'center', flexWrap: 'wrap' }}
              >
                {project.project_owner_name && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Avatar sx={{ width: 22, height: 22, fontSize: 10, bgcolor: '#5B45F5' }}>
                      {getInitials(project.project_owner_name)}
                    </Avatar>
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                      Owner:{' '}
                      <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
                        {project.project_owner_name}
                      </Box>
                    </Typography>
                  </Box>
                )}

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                  <CalendarMonthOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                    {formatShortDate(project.start_date)} – {formatShortDate(project.end_date)}
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                  <GroupsOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                    {displayMemberCount} Member{displayMemberCount === 1 ? '' : 's'}
                  </Typography>
                </Box>
              </Stack>
            </Box>
          </Box>

          {canEditProject && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() => setEditOpen(true)}
              sx={{ textTransform: 'none', borderRadius: '8px', flexShrink: 0 }}
            >
              Edit Project
            </Button>
          )}
        </Box>
      </Paper>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 14 },
            '& .Mui-selected': { color: '#5B45F5' },
            '& .MuiTabs-indicator': { bgcolor: '#5B45F5' },
          }}
        >
          <Tab value="overview" label="Overview" />
          <Tab
            value="iterations"
            label={isWaterfall ? `Milestones (${iterationCount})` : `Sprints (${iterationCount})`}
          />
          <Tab value="modules" label={`Modules (${modules.length})`} />
          <Tab value="team" label={`Team (${displayMemberCount})`} />
          <Tab value="budget" label="Budget & Cost" />
        </Tabs>
      </Box>

      {activeTab === 'overview' && (
        <ProjectOverviewTab
          project={project}
          sprints={sprints}
          milestones={milestones}
          modules={modules}
          issues={issues}
          testCases={testCases}
          members={members}
          isWaterfall={isWaterfall}
        />
      )}

      {activeTab === 'iterations' && (
        <ProjectSprintsTab
          projectId={project.id}
          isWaterfall={isWaterfall}
          sprints={sprints}
          milestones={milestones}
          modules={modules}
          issues={issues}
          testCases={testCases}
          statuses={statuses}
          members={members}
          selectedIterationId={selectedIterationId}
          onSelectIteration={handleSelectIteration}
          canManage={canManageProject}
        />
      )}

      {activeTab === 'modules' && (
        <ProjectModulesTab
          projectId={project.id}
          isWaterfall={isWaterfall}
          sprints={sprints}
          milestones={milestones}
          modules={modules}
          issues={issues}
          testCases={testCases}
          statuses={statuses}
          members={members}
          canManage={canManageProject}
        />
      )}

      {activeTab === 'team' && (
        <ProjectTeamTab
          project={project}
          members={members}
          allUsers={directoryUsers}
          canManage={canManageProject}
        />
      )}

      {activeTab === 'budget' && (
        <ProjectBudgetTab
          project={project}
          onEditProject={() => setEditOpen(true)}
          canManage={canManageProject}
        />
      )}

      {canManageProject && (
        <EditProjectModal
          open={editOpen}
          project={project}
          onClose={() => setEditOpen(false)}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['projects', 'detail', project.id] });
          }}
        />
      )}
    </Box>
  );
}
