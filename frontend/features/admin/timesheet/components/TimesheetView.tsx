'use client';

import { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Badge from '@mui/material/Badge';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import LinearProgress from '@mui/material/LinearProgress';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import DateRangeIcon from '@mui/icons-material/DateRange';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HighlightOffIcon from '@mui/icons-material/HighlightOff';
import SendIcon from '@mui/icons-material/Send';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import Card from '@/components/ui/Card/Card';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import {
  useTimeLogs,
  useTimesheetSummary,
  useDeleteTimeLog,
  useTimesheets,
  usePendingTimesheetApprovals,
  useSubmitTimesheet,
  useApproveTimesheet,
} from '../hooks/useTimeLogs';
import { useUsers } from '@/features/admin/users/hooks/useUsers';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import LogTimeModal from './LogTimeModal';
import GenerateTimesheetModal from './GenerateTimesheetModal';
import TimesheetDetailModal from './TimesheetDetailModal';
import RejectTimesheetModal from './RejectTimesheetModal';
import type { TimeLog, Timesheet, TimesheetStatus } from '../types/timesheet.types';

function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

const ACTIVITY_COLORS: Record<string, 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success' | 'default'> = {
  'Bug Fixing': 'error',
  'Investigation': 'warning',
  'Testing': 'info',
  'Code Review': 'primary',
  'Documentation': 'default',
  'Architecture & Design': 'secondary',
  'Meeting': 'default',
};

const STATUS_COLOR_MAP: Record<TimesheetStatus, 'default' | 'primary' | 'warning' | 'success' | 'error'> = {
  DRAFT: 'default',
  SUBMITTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

export default function TimesheetView() {
  const toast = useToast();
  const { user, isAdmin, canAny } = useTenantPermissions();
  const canWriteTimesheets = canAny(PERMISSIONS.timesheetsWrite);
  const canApproveTimesheets = canAny(PERMISSIONS.timesheetsApprove);
  const canManageTimesheets = canAny(PERMISSIONS.timesheetsManage);
  const canViewUsers =
    isAdmin ||
    canAny([
      ...PERMISSIONS.usersView,
      ...PERMISSIONS.timesheetsApprove,
      ...PERMISSIONS.timesheetsManage,
    ]);
  const canReadProjects = canAny([
    ...PERMISSIONS.projectsView,
    ...PERMISSIONS.issuesView,
    ...PERMISSIONS.testCasesView,
    ...PERMISSIONS.testRunsView,
    ...PERMISSIONS.timesheetsView,
  ]);

  const [currentTab, setCurrentTab] = useState<number>(0);

  // Modals state
  const [logOpen, setLogOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [detailTimesheetId, setDetailTimesheetId] = useState<string | null>(null);
  const [rejectTimesheetId, setRejectTimesheetId] = useState<string | null>(null);

  // View mode for time logs (list vs summary)
  const [viewMode, setViewMode] = useState<'list' | 'summary'>('list');

  // Time Logs Filters
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [dateRangePreset, setDateRangePreset] = useState<'this_week' | 'this_month' | 'all'>('this_month');

  // Timesheets Filters
  const [timesheetStatusFilter, setTimesheetStatusFilter] = useState<string>('all');
  const [timesheetUserFilter, setTimesheetUserFilter] = useState<string>('all');

  // Compute dates based on preset
  const { startDate, endDate } = useMemo(() => {
    const today = new Date();
    if (dateRangePreset === 'this_week') {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(today.setDate(diff));
      return {
        startDate: monday.toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
      };
    }
    if (dateRangePreset === 'this_month') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        startDate: firstDay.toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
      };
    }
    return { startDate: undefined, endDate: undefined };
  }, [dateRangePreset]);

  // Master users and projects
  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'all' },
    { enabled: canViewUsers },
  );
  const allUsers = usersData?.items ?? [];

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: canReadProjects },
  );
  const allProjects = projectsData?.items ?? [];

  // Time Logs query
  const filterParams = useMemo(() => ({
    user_id: selectedUser !== 'all' ? selectedUser : undefined,
    project_id: selectedProject !== 'all' ? selectedProject : undefined,
    start_date: startDate,
    end_date: endDate,
  }), [selectedUser, selectedProject, startDate, endDate]);

  const { data: logs = [], isLoading: loadingLogs, isError, refetch: refetchLogs } = useTimeLogs(filterParams);
  const { data: summary } = useTimesheetSummary(filterParams);
  const deleteMutation = useDeleteTimeLog();

  // Periodic Timesheets query
  const timesheetParams = useMemo(() => ({
    status: timesheetStatusFilter !== 'all' ? timesheetStatusFilter : undefined,
    user_id: timesheetUserFilter !== 'all' ? timesheetUserFilter : undefined,
  }), [timesheetStatusFilter, timesheetUserFilter]);

  const {
    data: timesheets = [],
    isLoading: loadingTimesheets,
    refetch: refetchTimesheets,
  } = useTimesheets(timesheetParams);

  // Pending Approvals query
  const {
    data: pendingApprovals = [],
    isLoading: loadingApprovals,
    refetch: refetchApprovals,
  } = usePendingTimesheetApprovals({ enabled: canApproveTimesheets });

  // Mutations
  const submitMutation = useSubmitTimesheet();
  const approveMutation = useApproveTimesheet();

  const handleDeleteLog = (log: TimeLog) => {
    if (log.timesheet_status === 'APPROVED') {
      toast.error('This time log is part of an approved timesheet and cannot be deleted.');
      return;
    }
    if (confirm(`Delete time log of ${log.hours}h by ${log.user_name || 'user'}?`)) {
      deleteMutation.mutate(log.id, {
        onSuccess: () => {
          toast.success('Time log deleted');
          refetchTimesheets();
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      });
    }
  };

  const handleQuickSubmit = async (ts: Timesheet) => {
    try {
      await submitMutation.mutateAsync({ id: ts.id });
      toast.success('Timesheet submitted for approval!');
      refetchTimesheets();
      refetchApprovals();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleQuickApprove = async (ts: Timesheet) => {
    try {
      await approveMutation.mutateAsync(ts.id);
      toast.success('Timesheet approved!');
      refetchTimesheets();
      refetchApprovals();
      refetchLogs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const totalHours = summary?.total_hours ?? logs.reduce((acc, l) => acc + Number(l.hours), 0);
  const totalEntries = summary?.total_entries ?? logs.length;
  const distinctUsers = new Set(logs.map((l) => l.user_id)).size;

  return (
    <PageContainer>
      <PageHeader
        title="Timesheets & Work Logs"
        subtitle="Log atomic work hours on bugs & tasks, generate periodic timesheets, and run approval workflows"
        action={
          canWriteTimesheets ? (
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              {currentTab === 0 && (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setLogOpen(true)}
                  sx={{ py: 1, px: 2.5, fontSize: 14 }}
                >
                  Log Time
                </Button>
              )}
              {currentTab === 1 && (
                <Button
                  variant="contained"
                  startIcon={<DateRangeIcon />}
                  onClick={() => setGenerateOpen(true)}
                  sx={{ py: 1, px: 2.5, fontSize: 14 }}
                >
                  Generate Timesheet
                </Button>
              )}
            </Box>
          ) : undefined
        }
      />

      {/* Tabs Navigation */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs
          value={currentTab}
          onChange={(_, val) => setCurrentTab(val)}
          aria-label="Timesheet views"
        >
          <Tab
            icon={<AccessTimeOutlinedIcon />}
            iconPosition="start"
            label="Time Logs"
            sx={{ fontWeight: 600, textTransform: 'none', fontSize: 15 }}
          />
          <Tab
            icon={<DateRangeIcon />}
            iconPosition="start"
            label="Periodic Timesheets"
            sx={{ fontWeight: 600, textTransform: 'none', fontSize: 15 }}
          />
          {canApproveTimesheets && (
            <Tab
              icon={
                <Badge
                  badgeContent={pendingApprovals.length}
                  color="error"
                  sx={{ '& .MuiBadge-badge': { fontSize: 11, height: 18, minWidth: 18 } }}
                >
                  <AssignmentTurnedInOutlinedIcon />
                </Badge>
              }
              iconPosition="start"
              label="Approvals"
              sx={{ fontWeight: 600, textTransform: 'none', fontSize: 15 }}
            />
          )}
        </Tabs>
      </Box>

      {/* TAB 0: TIME LOGS */}
      {currentTab === 0 && (
        <Box sx={{ display: 'grid', gap: 3 }}>
          {isError && (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => refetchLogs()}>
                  Retry
                </Button>
              }
            >
              Could not load timesheet logs.
            </Alert>
          )}

          {/* Stats Cards */}
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' },
            }}
          >
            <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: 'primary.main', width: 44, height: 44 }}>
                <AccessTimeOutlinedIcon />
              </Avatar>
              <Box>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                  Total Logged Hours
                </Typography>
                <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                  {totalHours.toFixed(1)}{' '}
                  <Typography component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>
                    hrs
                  </Typography>
                </Typography>
              </Box>
            </Card>

            <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: 'info.main', width: 44, height: 44 }}>
                <BugReportOutlinedIcon />
              </Avatar>
              <Box>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                  Work Entries
                </Typography>
                <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                  {totalEntries}{' '}
                  <Typography component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>
                    logs
                  </Typography>
                </Typography>
              </Box>
            </Card>

            <Card sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar sx={{ bgcolor: 'secondary.main', width: 44, height: 44 }}>
                <PeopleOutlinedIcon />
              </Avatar>
              <Box>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                  Active Contributors
                </Typography>
                <Typography sx={{ fontSize: 24, fontWeight: 700 }}>
                  {distinctUsers}{' '}
                  <Typography component="span" sx={{ fontSize: 14, color: 'text.secondary' }}>
                    users
                  </Typography>
                </Typography>
              </Box>
            </Card>
          </Box>

          {/* Filters & View Switcher */}
          <Card sx={{ p: 2 }}>
            <Box
              sx={{
                display: 'flex',
                gap: 2,
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>Date Range</InputLabel>
                  <Select
                    value={dateRangePreset}
                    label="Date Range"
                    onChange={(e) => setDateRangePreset(e.target.value as typeof dateRangePreset)}
                  >
                    <MenuItem value="this_week">This Week</MenuItem>
                    <MenuItem value="this_month">This Month</MenuItem>
                    <MenuItem value="all">All Time</MenuItem>
                  </Select>
                </FormControl>

                {canApproveTimesheets && canViewUsers && (
                  <FormControl size="small" sx={{ minWidth: 170 }}>
                    <InputLabel>Team Member</InputLabel>
                    <Select
                      value={selectedUser}
                      label="Team Member"
                      onChange={(e) => setSelectedUser(e.target.value)}
                    >
                      <MenuItem value="all">All Members</MenuItem>
                      {allUsers.map((u) => (
                        <MenuItem key={u.id} value={u.id}>
                          {u.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}

                {canReadProjects && (
                  <FormControl size="small" sx={{ minWidth: 170 }}>
                    <InputLabel>Project</InputLabel>
                    <Select
                      value={selectedProject}
                      label="Project"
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
                )}
              </Box>

              <ToggleButtonGroup
                size="small"
                value={viewMode}
                exclusive
                onChange={(_, v) => v && setViewMode(v)}
              >
                <ToggleButton value="list">
                  <FormatListBulletedIcon fontSize="small" sx={{ mr: 0.5 }} />
                  Table
                </ToggleButton>
                <ToggleButton value="summary">
                  <BarChartOutlinedIcon fontSize="small" sx={{ mr: 0.5 }} />
                  Breakdown
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Card>

          {loadingLogs && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

          {/* List Table */}
          {viewMode === 'list' && (
            <Card sx={{ overflow: 'hidden' }}>
              <TableContainer>
                <Table sx={{ minWidth: 800 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Team Member
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Bug / Issue
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Project
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Date
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Activity
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Hours
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Timesheet
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Work Description
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Action
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} sx={{ textAlign: 'center', py: 6 }}>
                          <AccessTimeOutlinedIcon sx={{ fontSize: 36, color: 'text.disabled', mb: 1 }} />
                          <Typography sx={{ color: 'text.secondary', fontSize: 14 }}>
                            No work logs found for this filter
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map((log) => {
                        const badgeColor = ACTIVITY_COLORS[log.activity_type] || 'default';
                        const isApproved = log.timesheet_status === 'APPROVED';

                        return (
                          <TableRow key={log.id} hover>
                            <TableCell sx={{ py: 1.75 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                                <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: 'primary.light' }}>
                                  {getInitials(log.user_name || 'U')}
                                </Avatar>
                                <Box>
                                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{log.user_name || '—'}</Typography>
                                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{log.user_email || ''}</Typography>
                                </Box>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Box>
                                <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'primary.main' }}>
                                  {log.issue_key || 'Issue'}
                                </Typography>
                                <Typography
                                  sx={{
                                    fontSize: 13,
                                    fontWeight: 500,
                                    maxWidth: 200,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {log.issue_title || '—'}
                                </Typography>
                              </Box>
                            </TableCell>
                            <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                              {log.project_name || '—'}
                            </TableCell>
                            <TableCell sx={{ fontSize: 13 }}>{log.spent_date}</TableCell>
                            <TableCell>
                              <Chip
                                label={log.activity_type}
                                size="small"
                                color={badgeColor}
                                variant="outlined"
                                sx={{ height: 22, fontSize: 11 }}
                              />
                            </TableCell>
                            <TableCell>
                              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                                {Number(log.hours).toFixed(1)}h
                              </Typography>
                            </TableCell>
                            <TableCell>
                              {log.timesheet_id ? (
                                <Tooltip title={isApproved ? 'Locked: Linked timesheet is approved' : 'Linked to timesheet'}>
                                  <Chip
                                    label={isApproved ? 'Locked · Approved' : 'Timesheet'}
                                    size="small"
                                    color={isApproved ? 'success' : 'default'}
                                    icon={isApproved ? <LockOutlinedIcon style={{ fontSize: 14 }} /> : undefined}
                                    sx={{ height: 22, fontSize: 11 }}
                                  />
                                </Tooltip>
                              ) : (
                                <Typography variant="caption" color="text.secondary">
                                  Unassigned
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell sx={{ fontSize: 12.5, color: 'text.secondary', maxWidth: 220 }}>
                              {log.description || '—'}
                            </TableCell>
                            <TableCell align="right">
                              {canWriteTimesheets && (isAdmin || canManageTimesheets || log.user_id === user?.id) ? (
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => handleDeleteLog(log)}
                                  disabled={isApproved}
                                  title={isApproved ? 'Cannot delete: timesheet is approved' : 'Delete log'}
                                >
                                  <DeleteOutlinedIcon fontSize="small" />
                                </IconButton>
                              ) : null}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}

          {/* Breakdown Mode */}
          {viewMode === 'summary' && (
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <Card sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: 15, fontWeight: 600, mb: 2 }}>Hours Logged by Team Member</Typography>
                {summary?.by_user.length === 0 ? (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>No data</Typography>
                ) : (
                  <Box sx={{ display: 'grid', gap: 2 }}>
                    {summary?.by_user.map((u) => {
                      const pct = totalHours > 0 ? (u.hours / totalHours) * 100 : 0;
                      return (
                        <Box key={u.name}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{u.name}</Typography>
                            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                              {u.hours.toFixed(1)} hrs ({pct.toFixed(0)}%)
                            </Typography>
                          </Box>
                          <LinearProgress variant="determinate" value={pct} sx={{ height: 6, borderRadius: 1 }} />
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Card>

              <Card sx={{ p: 2.5 }}>
                <Typography sx={{ fontSize: 15, fontWeight: 600, mb: 2 }}>Hours Logged by Activity Type</Typography>
                {summary?.by_activity.length === 0 ? (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>No data</Typography>
                ) : (
                  <Box sx={{ display: 'grid', gap: 2 }}>
                    {summary?.by_activity.map((act) => {
                      const pct = totalHours > 0 ? (act.hours / totalHours) * 100 : 0;
                      return (
                        <Box key={act.name}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{act.name}</Typography>
                            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                              {act.hours.toFixed(1)} hrs ({pct.toFixed(0)}%)
                            </Typography>
                          </Box>
                          <LinearProgress
                            variant="determinate"
                            value={pct}
                            color="secondary"
                            sx={{ height: 6, borderRadius: 1 }}
                          />
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Card>
            </Box>
          )}
        </Box>
      )}

      {/* TAB 1: PERIODIC TIMESHEETS */}
      {currentTab === 1 && (
        <Box sx={{ display: 'grid', gap: 3 }}>
          {/* Filters Bar */}
          <Card sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <FormControl size="small" sx={{ minWidth: 170 }}>
                <InputLabel>Status</InputLabel>
                <Select
                  value={timesheetStatusFilter}
                  label="Status"
                  onChange={(e) => setTimesheetStatusFilter(e.target.value)}
                >
                  <MenuItem value="all">All Statuses</MenuItem>
                  <MenuItem value="DRAFT">Draft</MenuItem>
                  <MenuItem value="SUBMITTED">Submitted</MenuItem>
                  <MenuItem value="APPROVED">Approved</MenuItem>
                  <MenuItem value="REJECTED">Rejected</MenuItem>
                </Select>
              </FormControl>

              {canApproveTimesheets && canViewUsers && (
                <FormControl size="small" sx={{ minWidth: 180 }}>
                  <InputLabel>Team Member</InputLabel>
                  <Select
                    value={timesheetUserFilter}
                    label="Team Member"
                    onChange={(e) => setTimesheetUserFilter(e.target.value)}
                  >
                    <MenuItem value="all">All Members</MenuItem>
                    {allUsers.map((u) => (
                      <MenuItem key={u.id} value={u.id}>
                        {u.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
            </Box>
          </Card>

          {loadingTimesheets && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

          {/* Timesheets List Table */}
          <Card sx={{ overflow: 'hidden' }}>
            <TableContainer>
              <Table sx={{ minWidth: 850 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Period
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Member
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Total Hours
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Entries
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Status
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Approver / Reviewer
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {timesheets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} sx={{ textAlign: 'center', py: 6 }}>
                        <DateRangeIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
                        <Typography sx={{ color: 'text.secondary', fontSize: 14 }}>
                          No periodic timesheets found.
                        </Typography>
                        {canWriteTimesheets && (
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<AddIcon />}
                            onClick={() => setGenerateOpen(true)}
                            sx={{ mt: 2 }}
                          >
                            Generate Your First Timesheet
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : (
                    timesheets.map((ts) => (
                      <TableRow key={ts.id} hover>
                        <TableCell sx={{ py: 1.75, fontWeight: 600 }}>
                          {ts.period_start} → {ts.period_end}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Avatar sx={{ width: 26, height: 26, fontSize: 10, bgcolor: 'secondary.light' }}>
                              {getInitials(ts.user_name || 'U')}
                            </Avatar>
                            <Box>
                              <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{ts.user_name || '—'}</Typography>
                              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{ts.user_email || ''}</Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography sx={{ fontSize: 14, fontWeight: 700, color: 'primary.main' }}>
                            {Number(ts.total_hours).toFixed(1)} hrs
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{ts.entries_count ?? 0}</TableCell>
                        <TableCell>
                          <Chip
                            label={ts.status}
                            size="small"
                            color={STATUS_COLOR_MAP[ts.status] || 'default'}
                            sx={{ fontWeight: 600, fontSize: 11 }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                          {ts.approved_by_name ? (
                            <Typography sx={{ fontSize: 12, color: 'success.main', fontWeight: 600 }}>
                              ✓ Approved by {ts.approved_by_name}
                            </Typography>
                          ) : ts.approver_role_name ? (
                            <Typography sx={{ fontSize: 12 }}>
                              Pending: {ts.approver_role_name}
                            </Typography>
                          ) : (
                            'Admin Review'
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
                            {(ts.status === 'DRAFT' || ts.status === 'REJECTED') &&
                              canWriteTimesheets &&
                              (isAdmin || canManageTimesheets || ts.user_id === user?.id) && (
                                <Button
                                  size="small"
                                  variant="contained"
                                  color="primary"
                                  startIcon={<SendIcon sx={{ fontSize: 14 }} />}
                                  onClick={() => handleQuickSubmit(ts)}
                                  sx={{ fontSize: 12, py: 0.5, px: 1.5 }}
                                >
                                  Submit
                                </Button>
                              )}
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 14 }} />}
                              onClick={() => setDetailTimesheetId(ts.id)}
                              sx={{ fontSize: 12, py: 0.5, px: 1.5 }}
                            >
                              Details
                            </Button>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* TAB 2: APPROVALS */}
      {canApproveTimesheets && currentTab === 2 && (
        <Box sx={{ display: 'grid', gap: 3 }}>
          <Alert severity="info" sx={{ mb: 1 }}>
            The following timesheets have been submitted and are routed to you or your role for formal approval.
          </Alert>

          {loadingApprovals && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

          <Card sx={{ overflow: 'hidden' }}>
            <TableContainer>
              <Table sx={{ minWidth: 850 }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Period
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Employee
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Total Hours
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Work Entries
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Submitted At
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Routing Role
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Approval Action
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pendingApprovals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} sx={{ textAlign: 'center', py: 6 }}>
                        <CheckCircleIcon sx={{ fontSize: 40, color: 'success.main', mb: 1 }} />
                        <Typography sx={{ color: 'text.primary', fontWeight: 600, fontSize: 15 }}>
                          All Caught Up!
                        </Typography>
                        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>
                          There are currently no timesheets awaiting your approval.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    pendingApprovals.map((ts) => (
                      <TableRow key={ts.id} hover>
                        <TableCell sx={{ py: 1.75, fontWeight: 600 }}>
                          {ts.period_start} → {ts.period_end}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: 'primary.light' }}>
                              {getInitials(ts.user_name || 'U')}
                            </Avatar>
                            <Box>
                              <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{ts.user_name || '—'}</Typography>
                              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{ts.user_email || ''}</Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography sx={{ fontSize: 15, fontWeight: 700, color: 'primary.main' }}>
                            {Number(ts.total_hours).toFixed(1)} hrs
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ fontSize: 13 }}>{ts.entries_count ?? 0}</TableCell>
                        <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                          {ts.submitted_at ? new Date(ts.submitted_at).toLocaleDateString() : '—'}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={ts.approver_role_name || 'Admin'}
                            size="small"
                            variant="outlined"
                            sx={{ fontSize: 11 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => setDetailTimesheetId(ts.id)}
                              sx={{ fontSize: 12, py: 0.5, px: 1.5 }}
                            >
                              Review
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              startIcon={<HighlightOffIcon sx={{ fontSize: 14 }} />}
                              onClick={() => setRejectTimesheetId(ts.id)}
                              sx={{ fontSize: 12, py: 0.5, px: 1.5 }}
                            >
                              Reject
                            </Button>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              startIcon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                              onClick={() => handleQuickApprove(ts)}
                              sx={{ fontSize: 12, py: 0.5, px: 1.5 }}
                            >
                              Approve
                            </Button>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* Modals */}
      {canWriteTimesheets && (
        <LogTimeModal
          open={logOpen}
          onClose={() => {
            setLogOpen(false);
            refetchLogs();
          }}
        />
      )}

      {canWriteTimesheets && (
        <GenerateTimesheetModal
          open={generateOpen}
          onClose={() => {
            setGenerateOpen(false);
            refetchTimesheets();
          }}
        />
      )}

      <TimesheetDetailModal
        open={Boolean(detailTimesheetId)}
        onClose={() => setDetailTimesheetId(null)}
        timesheetId={detailTimesheetId}
        onRefresh={() => {
          refetchTimesheets();
          if (canApproveTimesheets) refetchApprovals();
          refetchLogs();
        }}
      />

      {canApproveTimesheets && (
        <RejectTimesheetModal
          open={Boolean(rejectTimesheetId)}
          onClose={() => setRejectTimesheetId(null)}
          timesheetId={rejectTimesheetId}
          onSuccess={() => {
            refetchTimesheets();
            refetchApprovals();
          }}
        />
      )}
    </PageContainer>
  );
}
