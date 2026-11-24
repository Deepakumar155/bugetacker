'use client';

import { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import ReplayOutlinedIcon from '@mui/icons-material/ReplayOutlined';
import SpeedOutlinedIcon from '@mui/icons-material/SpeedOutlined';
import Card from '@/components/ui/Card/Card';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useAnalyticsOverview } from '../hooks/useAnalytics';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';

function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

export default function AnalyticsView() {
  const { canAny } = useTenantPermissions();
  const canReadProjects = canAny([
    ...PERMISSIONS.analyticsView,
    ...PERMISSIONS.projectsView,
    ...PERMISSIONS.issuesView,
    ...PERMISSIONS.testCasesView,
    ...PERMISSIONS.testRunsView,
  ]);

  const [days, setDays] = useState<number>(30);
  const [selectedProject, setSelectedProject] = useState<string>('all');

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: canReadProjects },
  );
  const allProjects = projectsData?.items ?? [];

  const filterParams = useMemo(() => ({
    days,
    project_id: selectedProject !== 'all' ? selectedProject : undefined,
  }), [days, selectedProject]);

  const { data: analytics, isLoading, isError, refetch } = useAnalyticsOverview(filterParams);

  const kpis = analytics?.kpis;
  const bugsByPriority = analytics?.bugs_by_priority ?? [];
  const bugsBySeverity = analytics?.bugs_by_severity ?? [];
  const bugsByState = analytics?.bugs_by_state ?? [];
  const activityHours = analytics?.activity_hours ?? [];
  const projectHealth = analytics?.project_health ?? [];
  const topContributors = analytics?.top_contributors ?? [];

  const totalPriorityCount = useMemo(
    () => bugsByPriority.reduce((acc, p) => acc + p.count, 0),
    [bugsByPriority]
  );

  const totalSeverityCount = useMemo(
    () => bugsBySeverity.reduce((acc, s) => acc + s.count, 0),
    [bugsBySeverity]
  );

  const totalActivityHours = useMemo(
    () => activityHours.reduce((acc, a) => acc + a.hours, 0),
    [activityHours]
  );

  return (
    <PageContainer>
      <PageHeader
        title="Analytics & Quality Insights"
        subtitle="Live delivery metrics, bug defect density, test execution pass rates, and velocity indicators"
        action={
          <Button
            variant="outlined"
            startIcon={<AutorenewIcon />}
            onClick={() => refetch()}
            size="small"
            sx={{ py: 0.75, px: 2, fontSize: 13 }}
          >
            Refresh Metrics
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {/* Filters Bar */}
        <Card sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel>Time Window</InputLabel>
              <Select
                value={days}
                label="Time Window"
                onChange={(e) => setDays(Number(e.target.value))}
              >
                <MenuItem value={7}>Last 7 Days</MenuItem>
                <MenuItem value={30}>Last 30 Days</MenuItem>
                <MenuItem value={90}>Last 90 Days</MenuItem>
                <MenuItem value={365}>Past Year</MenuItem>
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Project Scope</InputLabel>
              <Select
                value={selectedProject}
                label="Project Scope"
                onChange={(e) => setSelectedProject(e.target.value)}
              >
                <MenuItem value="all">All Projects</MenuItem>
                {allProjects.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Card>

        {isError && (
          <Alert severity="error">
            Failed to load analytics data. Please ensure the backend services are running.
          </Alert>
        )}

        {isLoading && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

        {/* 1. TOP STAT CARDS */}
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          }}
        >
          {/* Resolution Rate */}
          <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar sx={{ bgcolor: 'success.main', width: 44, height: 44 }}>
              <TrendingUpOutlinedIcon />
            </Avatar>
            <Box>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Resolution Rate
              </Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                {kpis ? `${kpis.resolution_rate}%` : '—'}
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                {kpis ? `${kpis.closed_issues} closed / ${kpis.total_issues} total` : ''}
              </Typography>
            </Box>
          </Card>

          {/* Reopen Rate */}
          <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar sx={{ bgcolor: 'warning.main', width: 44, height: 44 }}>
              <ReplayOutlinedIcon />
            </Avatar>
            <Box>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Reopen Rate
              </Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                {kpis ? `${kpis.reopen_rate}%` : '—'}
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                {kpis ? `${kpis.reopened_count} reopened defects` : ''}
              </Typography>
            </Box>
          </Card>

          {/* Test Pass Rate */}
          <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar sx={{ bgcolor: 'info.main', width: 44, height: 44 }}>
              <TaskAltOutlinedIcon />
            </Avatar>
            <Box>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Test Pass Rate
              </Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                {kpis ? `${kpis.test_pass_rate}%` : '—'}
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                {kpis ? `${kpis.passed_executions} passed / ${kpis.test_executions} runs` : ''}
              </Typography>
            </Box>
          </Card>

          {/* Total Logged Work Hours */}
          <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar sx={{ bgcolor: 'primary.main', width: 44, height: 44 }}>
              <AccessTimeOutlinedIcon />
            </Avatar>
            <Box>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                Logged Work Hours
              </Typography>
              <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                {kpis ? `${kpis.total_logged_hours} hrs` : '—'}
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                {kpis ? `${kpis.active_projects} active projects` : ''}
              </Typography>
            </Box>
          </Card>
        </Box>

        {/* 2. DEFECT DISTRIBUTIONS (SEVERITY & PRIORITY) */}
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
          {/* Bugs by Severity */}
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>
              Defects by Severity
            </Typography>
            {bugsBySeverity.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 4, textAlign: 'center' }}>
                No severity records logged in this timeframe.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 2 }}>
                {bugsBySeverity.map((item) => {
                  const pct = totalSeverityCount > 0 ? (item.count / totalSeverityCount) * 100 : 0;
                  return (
                    <Box key={item.name}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{item.name}</Typography>
                        <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                          {item.count} ({pct.toFixed(0)}%)
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        sx={{
                          height: 7,
                          borderRadius: 1,
                          bgcolor: 'action.hover',
                          '& .MuiLinearProgress-bar': { bgcolor: item.color || 'primary.main' },
                        }}
                      />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>

          {/* Bugs by Priority */}
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>
              Defects by Priority
            </Typography>
            {bugsByPriority.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 4, textAlign: 'center' }}>
                No priority records logged in this timeframe.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 2 }}>
                {bugsByPriority.map((item) => {
                  const pct = totalPriorityCount > 0 ? (item.count / totalPriorityCount) * 100 : 0;
                  return (
                    <Box key={item.name}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{item.name}</Typography>
                        <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                          {item.count} ({pct.toFixed(0)}%)
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        sx={{
                          height: 7,
                          borderRadius: 1,
                          bgcolor: 'action.hover',
                          '& .MuiLinearProgress-bar': { bgcolor: item.color || 'warning.main' },
                        }}
                      />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>
        </Box>

        {/* 3. WORK ACTIVITY VELOCITY & WORKFLOW STATE DISTRIBUTION */}
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
          {/* Work Hours by Activity */}
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>
              Work Hours by Activity
            </Typography>
            {activityHours.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 4, textAlign: 'center' }}>
                No work time logs recorded in this timeframe.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 2 }}>
                {activityHours.map((act) => {
                  const pct = totalActivityHours > 0 ? (act.hours / totalActivityHours) * 100 : 0;
                  return (
                    <Box key={act.activity}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{act.activity}</Typography>
                        <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                          {act.hours.toFixed(1)} hrs ({pct.toFixed(0)}%)
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        color="secondary"
                        sx={{ height: 7, borderRadius: 1 }}
                      />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>

          {/* Bugs by Workflow State */}
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>
              Issues Lifecycle Funnel
            </Typography>
            {bugsByState.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 4, textAlign: 'center' }}>
                No active issues in this window.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                {bugsByState.map((st) => (
                  <Box
                    key={st.state}
                    sx={{
                      p: 1.5,
                      minWidth: 120,
                      flex: '1 1 120px',
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'action.hover',
                    }}
                  >
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600 }}>
                      {st.state}
                    </Typography>
                    <Typography sx={{ fontSize: 20, fontWeight: 700, mt: 0.5 }}>
                      {st.count}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Card>
        </Box>

        {/* 4. PROJECT QUALITY & HEALTH MATRIX */}
        <Card sx={{ overflow: 'hidden' }}>
          <Box sx={{ p: 2.5, pb: 1.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700 }}>
              Project Quality & Defect Density Matrix
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Project
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Total Issues
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Open Bugs
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Closed Bugs
                  </TableCell>
                  <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Logged Hours
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                    Health Score
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {projectHealth.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No project records found.
                    </TableCell>
                  </TableRow>
                ) : (
                  projectHealth.map((p) => {
                    const isHealthy = p.health_score >= 70;
                    return (
                      <TableRow key={p.project_id} hover>
                        <TableCell sx={{ py: 1.5, fontWeight: 600 }}>
                          {p.project_name}
                        </TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{p.total_issues}</TableCell>
                        <TableCell sx={{ fontSize: 13, color: 'error.main', fontWeight: 600 }}>
                          {p.open_issues}
                        </TableCell>
                        <TableCell sx={{ fontSize: 13, color: 'success.main', fontWeight: 600 }}>
                          {p.closed_issues}
                        </TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{p.logged_hours} hrs</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${p.health_score}%`}
                            size="small"
                            color={isHealthy ? 'success' : 'warning'}
                            sx={{ fontWeight: 700, fontSize: 11 }}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>

        {/* 5. TEAM VELOCITY & TOP CONTRIBUTORS */}
        {topContributors.length > 0 && (
          <Card sx={{ p: 2.5 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 700, mb: 2 }}>
              Team Velocity & Top Contributors
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
              }}
            >
              {topContributors.map((c) => (
                <Box
                  key={c.user_id}
                  sx={{
                    p: 2,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'action.hover',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <Avatar sx={{ bgcolor: 'secondary.main', width: 38, height: 38, fontSize: 13, fontWeight: 700 }}>
                    {getInitials(c.name)}
                  </Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      {c.name}
                    </Typography>
                    <Typography noWrap sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {c.email}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5, mt: 0.5 }}>
                      <Typography sx={{ fontSize: 11.5, fontWeight: 600, color: 'success.main' }}>
                        ✓ {c.closed_issues} closed
                      </Typography>
                      <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                        ⏱ {c.logged_hours} hrs
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          </Card>
        )}
      </Box>
    </PageContainer>
  );
}
