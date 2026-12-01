'use client';

import { useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import AddIcon from '@mui/icons-material/Add';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { ENDPOINTS } from '@/api/endpoints';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { downloadCsv } from '@/lib/csv-export';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import ListToolbar from '@/components/data-display/ListToolbar/ListToolbar';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import { usePagedList } from '@/hooks/usePagedList';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useIssues } from '../hooks/useIssues';
import { useIssueMetaOptions } from '../hooks/useIssueMetaOptions';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import IssueStatusBadge from './IssueStatusBadge';
import PriorityBadge from './PriorityBadge';
import CreateIssueModal from './CreateIssueModal';
import IssueDetailDrawer from './IssueDetailDrawer';
import type { Issue } from '../types/issues.types';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import Avatar from '@mui/material/Avatar';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { getInitials } from '@/lib/utils';

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'BUG', label: 'Bug / Defect' },
  { value: 'ISSUE', label: 'Issue / Task' },
];

const COLUMNS = ['Issue / Defect', 'Status', 'Priority', 'SLA', 'Reported By (Created)', 'Assignee / Fixed By', 'Created Date'];

function formatSlaBadge(row: Issue) {
  if (!row.sla_status) return null;
  const rem = row.sla_remaining_hours ?? 0;
  const absH = Math.abs(rem);
  const timeText = absH >= 24 ? `${(absH / 24).toFixed(1)}d` : `${absH.toFixed(1)}h`;

  if (row.sla_status === 'BREACHED') {
    const label = row.sla_escalated_to ? `Breached (${timeText}) • Escalated` : `Breached (${timeText})`;
    return { label, color: 'error' as const, variant: 'filled' as const };
  }
  if (row.sla_status === 'AT_RISK') {
    return { label: `At Risk (${timeText} left)`, color: 'warning' as const, variant: 'filled' as const };
  }
  if (row.sla_status === 'MET') {
    return { label: 'SLA Met', color: 'success' as const, variant: 'outlined' as const };
  }
  return { label: `On Track (${timeText} left)`, color: 'success' as const, variant: 'outlined' as const };
}

function isResolvedIssue(row: Issue): boolean {
  const cat = (row.status_category ?? '').toUpperCase();
  const name = (row.status_name ?? '').toUpperCase();
  return (
    cat === 'RESOLVED' ||
    cat === 'CLOSED' ||
    name === 'VERIFIED' ||
    name === 'RESOLVED' ||
    name === 'CLOSED'
  );
}

export default function IssuesView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreateIssue = canAny(PERMISSIONS.issuesCreate);
  const canReadProjects = canAny([...PERMISSIONS.projectsView, ...PERMISSIONS.issuesView]);

  const [createOpen, setCreateOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const list = usePagedList({ project: 'all', category: 'all', priority: 'all', assignee: 'all' });

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: canReadProjects },
  );
  const projects = projectsData?.items ?? [];
  const projectFilterOptions = [
    { value: 'all', label: 'All Projects' },
    ...projects.map((p) => ({ value: p.id, label: `${p.name} (${p.key})` })),
  ];
  const projectNameMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects],
  );

  const { priorities, users } = useIssueMetaOptions();
  const priorityFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'All Priorities' },
      ...priorities.map((p) => ({ value: p.id, label: p.display_name })),
    ],
    [priorities],
  );
  const assigneeFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'All Assignees' },
      ...users.map((u) => ({ value: u.id, label: u.name })),
    ],
    [users],
  );

  const { data, isFetching, isError, refetch } = useIssues({
    page: list.page,
    limit: list.pageSize,
    search: list.debouncedSearch,
    project_id: list.filters.project !== 'all' ? list.filters.project : undefined,
    category: list.filters.category !== 'all' ? list.filters.category : undefined,
    priority_id: list.filters.priority !== 'all' ? list.filters.priority : undefined,
    assignee_id: list.filters.assignee !== 'all' ? list.filters.assignee : undefined,
  });

  const rows = (data?.items ?? []) as Issue[];

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await downloadCsv(ENDPOINTS.issues.exportCsv, 'issues_and_bugs.csv', {
        search: list.debouncedSearch,
        project_id: list.filters.project,
        issue_category: list.filters.category,
        priority_id: list.filters.priority,
        assignee_id: list.filters.assignee,
      });
      toast.success('Exported issues_and_bugs.csv');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Issues & Bugs"
        subtitle="Track, fix, verify, and close issues, bugs, and defects"
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <MuiButton
              variant="outlined"
              startIcon={<DownloadOutlinedIcon />}
              disabled={exportingCsv}
              onClick={handleExportCsv}
              sx={{ py: 0.9, px: 2, fontSize: 13.5, textTransform: 'none', borderRadius: '10px', fontWeight: 600 }}
            >
              {exportingCsv ? 'Exporting...' : 'Export CSV'}
            </MuiButton>
            {canCreateIssue && (
              <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
                New Issue
              </Button>
            )}
          </Box>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <ListToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder="Search issues..."
          filters={[
            { key: 'project', value: list.filters.project, onChange: (v) => list.setFilter('project', v), options: projectFilterOptions },
            { key: 'category', value: list.filters.category, onChange: (v) => list.setFilter('category', v), options: CATEGORY_OPTIONS },
            { key: 'priority', value: list.filters.priority, onChange: (v) => list.setFilter('priority', v), options: priorityFilterOptions },
            { key: 'assignee', value: list.filters.assignee, onChange: (v) => list.setFilter('assignee', v), options: assigneeFilterOptions },
          ]}
        />

        {isError && (
          <Alert severity="error" action={<MuiButton color="inherit" size="small" onClick={() => refetch()}>Retry</MuiButton>}>
            Could not load issues.
          </Alert>
        )}

        <Card sx={{ position: 'relative', overflow: 'hidden' }}>
          {isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
          <TableContainer>
            <Table sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow>
                  {COLUMNS.map((col) => (
                    <TableCell key={col} sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', borderColor: 'divider' }}>
                      {col}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 && !isFetching ? (
                  <TableRow>
                    <TableCell colSpan={COLUMNS.length} sx={{ borderBottom: 0 }}>
                      <EmptyState title="No issues found" description="Create your first issue to get started" />
                    </TableCell>
                  </TableRow>
                ) : rows.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    onClick={() => setSelectedIssue(row)}
                    sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                  >
                    <TableCell sx={{ py: 1.75, fontSize: 14, borderColor: 'divider' }}>
                      <Box sx={{ fontSize: 11, color: 'text.secondary', display: 'flex', gap: 0.75, alignItems: 'center', mb: 0.25, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600 }}>{row.issue_key ?? row.issue_number ?? row.category}</span>
                        {row.sprint_name && (
                          <Chip label={row.sprint_name} size="small" sx={{ height: 18, fontSize: 10, bgcolor: 'primary.light', color: 'primary.dark' }} />
                        )}
                        {row.milestone_name && (
                          <Chip label={row.milestone_name} size="small" sx={{ height: 18, fontSize: 10, bgcolor: 'secondary.light', color: 'secondary.dark' }} />
                        )}
                        {row.module_name && (
                          <Chip label={row.module_name} size="small" sx={{ height: 18, fontSize: 10 }} />
                        )}
                      </Box>
                      <Box sx={{ fontWeight: 500 }}>{row.title}</Box>
                    </TableCell>
                    <TableCell sx={{ py: 1.75, borderColor: 'divider' }}>
                      <IssueStatusBadge statusName={row.status_name} statusColor={row.status_color} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75, borderColor: 'divider' }}>
                      <PriorityBadge priority={row.priority_name || row.priority} colorHex={row.priority_color} />
                    </TableCell>
                    <TableCell sx={{ py: 1.75, borderColor: 'divider' }}>
                      {(() => {
                        const badge = formatSlaBadge(row);
                        if (!badge) {
                          return <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>—</Typography>;
                        }
                        const tip = row.sla_escalated_to
                          ? `Target: ${row.sla_target_hours}h • Reported to ${row.sla_escalated_to}`
                          : `Target: ${row.sla_target_hours}h`;
                        return (
                          <Tooltip title={tip}>
                            <Chip
                              label={badge.label}
                              size="small"
                              color={badge.color}
                              variant={badge.variant}
                              sx={{ height: 22, fontSize: 11, fontWeight: 600 }}
                            />
                          </Tooltip>
                        );
                      })()}
                    </TableCell>
                    <TableCell sx={{ py: 1.75, borderColor: 'divider' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Avatar sx={{ width: 26, height: 26, fontSize: 11, bgcolor: 'primary.main' }}>
                          {getInitials(row.reporter_name || 'Admin')}
                        </Avatar>
                        <Box>
                          <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>
                            {row.reporter_name || 'Admin'}
                          </Typography>
                          <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                            Created by
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ py: 1.75, fontSize: 13, borderColor: 'divider' }}>
                      {(() => {
                        const people = row.assignees?.length
                          ? row.assignees
                          : (row.assignee_name ? [{ id: row.assignee_id || 'primary', name: row.assignee_name }] : []);
                        const teams = row.teams ?? [];
                        const resolved = isResolvedIssue(row);

                        if (people.length === 0 && teams.length === 0) {
                          return (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Avatar sx={{ width: 26, height: 26, fontSize: 11, bgcolor: 'action.disabledBackground' }}>
                                {getInitials('Unassigned')}
                              </Avatar>
                              <Box>
                                <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>
                                  Unassigned
                                </Typography>
                                {resolved ? (
                                  <Chip
                                    label="Fixed & Resolved"
                                    size="small"
                                    color="success"
                                    variant="outlined"
                                    sx={{ height: 16, fontSize: 9.5, fontWeight: 700, mt: 0.25 }}
                                  />
                                ) : (
                                  <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                                    Assignee
                                  </Typography>
                                )}
                              </Box>
                            </Box>
                          );
                        }

                        return (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                            {people.length > 0 && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Avatar sx={{ width: 26, height: 26, fontSize: 11, bgcolor: 'secondary.main' }}>
                                  {getInitials(people[0].name)}
                                </Avatar>
                                <Box>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                                    <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>
                                      {people[0].name}
                                    </Typography>
                                    {people.length > 1 && (
                                      <Chip
                                        label={`+${people.length - 1} more`}
                                        size="small"
                                        sx={{ height: 17, fontSize: 10, fontWeight: 600 }}
                                      />
                                    )}
                                  </Box>
                                  {resolved ? (
                                    <Chip
                                      label="Fixed & Resolved"
                                      size="small"
                                      color="success"
                                      variant="outlined"
                                      sx={{ height: 16, fontSize: 9.5, fontWeight: 700, mt: 0.25 }}
                                    />
                                  ) : (
                                    <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                                      {people.length > 1 ? 'Co-Assignees' : 'Assignee'}
                                    </Typography>
                                  )}
                                </Box>
                              </Box>
                            )}
                            {teams.length > 0 && (
                              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                {teams.map((t) => (
                                  <Chip
                                    key={t.id}
                                    icon={<GroupsOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                                    label={t.name}
                                    size="small"
                                    color="primary"
                                    variant="outlined"
                                    sx={{ height: 19, fontSize: 10.5, fontWeight: 600 }}
                                  />
                                ))}
                                {people.length === 0 && resolved && (
                                  <Chip
                                    label="Fixed & Resolved"
                                    size="small"
                                    color="success"
                                    variant="outlined"
                                    sx={{ height: 16, fontSize: 9.5, fontWeight: 700 }}
                                  />
                                )}
                              </Box>
                            )}
                          </Box>
                        );
                      })()}
                    </TableCell>
                    <TableCell sx={{ py: 1.75, fontSize: 13, color: 'text.secondary', borderColor: 'divider' }}>
                      {new Date(row.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>

        <Pagination
          page={list.page}
          pageSize={list.pageSize}
          total={data?.total ?? 0}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
        />
      </Box>

      {canCreateIssue && (
        <CreateIssueModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          defaultProjectId={list.filters.project !== 'all' ? list.filters.project : undefined}
        />
      )}
      <IssueDetailDrawer
        issue={selectedIssue}
        projectName={selectedIssue?.project_id ? projectNameMap.get(selectedIssue.project_id) : undefined}
        open={!!selectedIssue}
        onClose={() => setSelectedIssue(null)}
        onDeleted={() => setSelectedIssue(null)}
      />
    </PageContainer>
  );
}
