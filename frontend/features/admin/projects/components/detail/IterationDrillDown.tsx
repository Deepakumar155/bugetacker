'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchIcon from '@mui/icons-material/Search';
import type { Issue } from '@/features/admin/issues/types/issues.types';
import type { TestCase } from '@/features/admin/test-management/types/test-management.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import type { Milestone, ProjectMetaOption, ProjectModule, Sprint } from '../../types/projects.types';
import {
  calcDurationDays,
  formatShortDate,
  PriorityPill,
  SectionCard,
  StatusPill,
} from '../../utils/project-ui';
import { AddModuleModal, DeleteModuleDialog, EditModuleModal } from './ModuleModals';
import { isIssueOpen } from './ProjectOverviewTab';

interface IterationDrillDownProps {
  projectId: string;
  isWaterfall: boolean;
  sprint: Sprint | null;
  milestone: Milestone | null;
  sprints: Sprint[];
  milestones: Milestone[];
  modules: ProjectModule[];
  issues: Issue[];
  testCases: TestCase[];
  statuses: ProjectMetaOption[];
  members: TenantUser[];
  onBack: () => void;
  onEditSprint?: (sprint: Sprint) => void;
  canManage?: boolean;
}

function InfoTile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Box sx={{ p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider' }}>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>{label}</Typography>
      {typeof value === 'string' ? (
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{value}</Typography>
      ) : (
        value
      )}
    </Box>
  );
}

export default function IterationDrillDown({
  projectId,
  isWaterfall,
  sprint,
  milestone,
  sprints,
  milestones,
  modules,
  issues,
  testCases,
  statuses,
  members,
  onBack,
  onEditSprint,
  canManage = false,
}: IterationDrillDownProps) {
  const [subTab, setSubTab] = useState<'modules' | 'details' | 'work'>('modules');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editingMod, setEditingMod] = useState<ProjectModule | null>(null);
  const [deletingMod, setDeletingMod] = useState<ProjectModule | null>(null);

  const activeId = sprint?.id ?? milestone?.id ?? '';
  const title = sprint?.sprint_name ?? milestone?.milestone_name ?? '';
  const start = sprint?.start_date ?? milestone?.planned_start_date;
  const end = sprint?.end_date ?? milestone?.planned_end_date;
  const summary = sprint?.goal ?? milestone?.description ?? '';
  const statusName = sprint?.status_name ?? milestone?.status_name;
  const createdBy = sprint?.created_by_name ?? milestone?.created_by_name;
  const createdAt = sprint?.created_at ?? milestone?.created_at;

  const allScopedModules = useMemo(
    () => modules.filter((m) => (isWaterfall ? m.milestone_id === activeId : m.sprint_id === activeId)),
    [modules, isWaterfall, activeId],
  );

  const visibleModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allScopedModules;
    return allScopedModules.filter(
      (m) =>
        m.module_name.toLowerCase().includes(q) ||
        (m.module_code ?? '').toLowerCase().includes(q) ||
        (m.description ?? '').toLowerCase().includes(q),
    );
  }, [allScopedModules, search]);

  const scopedIssues = useMemo(
    () => issues.filter((i) => (isWaterfall ? i.milestone_id === activeId : i.sprint_id === activeId)),
    [issues, isWaterfall, activeId],
  );

  const scopedTestCases = useMemo(
    () => testCases.filter((tc) => (isWaterfall ? tc.milestone_id === activeId : tc.sprint_id === activeId)),
    [testCases, isWaterfall, activeId],
  );

  const openCount = scopedIssues.filter(isIssueOpen).length;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: '14px', borderColor: 'divider' }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
            mb: 1.5,
          }}
        >
          <Button
            size="small"
            startIcon={<ArrowBackIcon fontSize="small" />}
            onClick={onBack}
            sx={{ textTransform: 'none', fontWeight: 600, color: '#5B45F5', px: 1 }}
          >
            Back to {isWaterfall ? 'Milestones' : 'Sprints'}
          </Button>
          <Stack direction="row" spacing={1}>
            {canManage && sprint && onEditSprint && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<EditOutlinedIcon fontSize="small" />}
                onClick={() => onEditSprint(sprint)}
                sx={{ textTransform: 'none', borderRadius: '8px' }}
              >
                Edit Sprint
              </Button>
            )}
            {canManage && (
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon fontSize="small" />}
                onClick={() => setAddOpen(true)}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  bgcolor: '#5B45F5',
                  '&:hover': { bgcolor: '#4B36E0' },
                }}
              >
                Add Module
              </Button>
            )}
          </Stack>
        </Box>

        <Stack direction="row" spacing={1.25} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography sx={{ fontSize: 20, fontWeight: 700 }}>{title}</Typography>
          <StatusPill name={statusName} fallback="Planned" />
          <Chip
            size="small"
            label={`${formatShortDate(start)} – ${formatShortDate(end)}`}
            variant="outlined"
            sx={{ fontSize: 12 }}
          />
          <Chip
            size="small"
            label={calcDurationDays(start, end)}
            sx={{
              fontSize: 12,
              bgcolor: 'rgba(91, 69, 245, 0.1)',
              color: '#5B45F5',
              fontWeight: 600,
            }}
          />
        </Stack>

        {summary && (
          <Typography sx={{ mt: 1, fontSize: 13.5, color: 'text.secondary' }}>
            {summary}
          </Typography>
        )}
      </Paper>

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={subTab}
          onChange={(_, v) => setSubTab(v)}
          sx={{
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 13.5 },
            '& .Mui-selected': { color: '#5B45F5' },
            '& .MuiTabs-indicator': { bgcolor: '#5B45F5' },
          }}
        >
          <Tab value="modules" label={`Modules (${allScopedModules.length})`} />
          <Tab value="details" label={isWaterfall ? 'Milestone Details' : 'Sprint Details'} />
          <Tab value="work" label={`Linked Work (${scopedTestCases.length + scopedIssues.length})`} />
        </Tabs>
      </Box>

      {subTab === 'modules' && (
        <SectionCard
          title="Modules"
          action={
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search modules..."
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{ width: { xs: '100%', sm: 230 } }}
              />
              {canManage && (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddIcon fontSize="small" />}
                  onClick={() => setAddOpen(true)}
                  sx={{
                    textTransform: 'none',
                    borderRadius: '8px',
                    bgcolor: '#5B45F5',
                    '&:hover': { bgcolor: '#4B36E0' },
                  }}
                >
                  Add Module
                </Button>
              )}
            </Stack>
          }
        >
          {visibleModules.length === 0 ? (
            <Typography sx={{ py: 4, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}>
              No modules linked to this {isWaterfall ? 'milestone' : 'sprint'} yet.
            </Typography>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Module Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Description</TableCell>
                    <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Test Cases</TableCell>
                    <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Open Issues</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Created</TableCell>
                    {canManage && (
                      <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleModules.map((mod, idx) => {
                    const tcCount = testCases.filter((t) => t.project_module_id === mod.id).length;
                    const openIss = issues.filter(
                      (i) => i.project_module_id === mod.id && isIssueOpen(i),
                    ).length;
                    return (
                      <TableRow key={mod.id} hover>
                        <TableCell>{idx + 1}</TableCell>
                        <TableCell>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                            {mod.module_name}
                          </Typography>
                          {mod.module_code && (
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontFamily: 'monospace' }}>
                              {mod.module_code}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 260 }}>
                          <Typography sx={{ fontSize: 13, color: 'text.secondary' }} noWrap>
                            {mod.description || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">{tcCount}</TableCell>
                        <TableCell align="center">{openIss}</TableCell>
                        <TableCell>
                          <StatusPill name={mod.status_name} fallback="Not Started" />
                        </TableCell>
                        <TableCell sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                          {formatShortDate(mod.created_at)}
                        </TableCell>
                        {canManage && (
                          <TableCell align="right">
                            <Tooltip title="Edit module">
                              <IconButton size="small" onClick={() => setEditingMod(mod)}>
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete module">
                              <IconButton size="small" color="error" onClick={() => setDeletingMod(mod)}>
                                <DeleteOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </SectionCard>
      )}

      {subTab === 'details' && (
        <SectionCard title={isWaterfall ? 'Milestone Details' : 'Sprint Details'}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
              gap: 2,
            }}
          >
            <InfoTile label={isWaterfall ? 'Milestone Name' : 'Sprint Name'} value={title} />
            <InfoTile label="Status" value={<StatusPill name={statusName} fallback="Planned" />} />
            <InfoTile label="Start Date" value={formatShortDate(start)} />
            <InfoTile label="End Date" value={formatShortDate(end)} />
            <InfoTile label="Duration" value={calcDurationDays(start, end)} />
            <InfoTile label="Created By" value={createdBy || '—'} />
            <InfoTile label="Created On" value={formatShortDate(createdAt)} />
            <InfoTile
              label="Work Summary"
              value={`${allScopedModules.length} Modules · ${scopedTestCases.length} Test Cases · ${openCount} Open Issues`}
            />
          </Box>
          {summary && (
            <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>
                {isWaterfall ? 'Description' : 'Goal'}
              </Typography>
              <Typography sx={{ fontSize: 13.5 }}>{summary}</Typography>
            </Box>
          )}
        </SectionCard>
      )}

      {subTab === 'work' && (
        <Stack spacing={2.5}>
          <SectionCard title={`Test Cases (${scopedTestCases.length})`}>
            {scopedTestCases.length === 0 ? (
              <Typography sx={{ py: 2, fontSize: 13.5, color: 'text.secondary' }}>
                No test cases assigned to this {isWaterfall ? 'milestone' : 'sprint'}.
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Key</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Title</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Module</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Priority</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scopedTestCases.map((tc) => (
                      <TableRow key={tc.id} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12.5 }}>
                          {tc.case_key || '—'}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{tc.title}</TableCell>
                        <TableCell>{tc.module_name || '—'}</TableCell>
                        <TableCell>
                          <PriorityPill name={tc.priority_name ?? tc.priority} />
                        </TableCell>
                        <TableCell>
                          <StatusPill name={tc.status} fallback="Active" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>

          <SectionCard title={`Issues (${scopedIssues.length})`}>
            {scopedIssues.length === 0 ? (
              <Typography sx={{ py: 2, fontSize: 13.5, color: 'text.secondary' }}>
                No issues linked to this {isWaterfall ? 'milestone' : 'sprint'}.
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Key</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Title</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Module</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Priority</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Assignee</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scopedIssues.map((iss) => (
                      <TableRow key={iss.id} hover>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12.5 }}>
                          {iss.issue_key || '—'}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{iss.title}</TableCell>
                        <TableCell>{iss.module_name || '—'}</TableCell>
                        <TableCell>
                          <PriorityPill name={iss.priority_name ?? iss.priority} />
                        </TableCell>
                        <TableCell>
                          <StatusPill name={iss.status_name} fallback="Open" />
                        </TableCell>
                        <TableCell>{iss.assignee_name || 'Unassigned'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>
        </Stack>
      )}

      <AddModuleModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        projectId={projectId}
        isWaterfall={isWaterfall}
        sprints={sprints}
        milestones={milestones}
        statuses={statuses}
        members={members}
        fixedSprint={sprint}
        fixedMilestone={milestone}
      />
      <EditModuleModal
        moduleItem={editingMod}
        onClose={() => setEditingMod(null)}
        projectId={projectId}
        statuses={statuses}
        members={members}
      />
      <DeleteModuleDialog
        moduleItem={deletingMod}
        onClose={() => setDeletingMod(null)}
        projectId={projectId}
      />
    </Box>
  );
}
