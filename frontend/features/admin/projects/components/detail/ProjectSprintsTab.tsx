'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import type { Issue } from '@/features/admin/issues/types/issues.types';
import type { TestCase } from '@/features/admin/test-management/types/test-management.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import type { Milestone, ProjectMetaOption, ProjectModule, Sprint } from '../../types/projects.types';
import {
  calcDurationDays,
  formatShortDate,
  KpiStatCard,
  SectionCard,
  StatusPill,
} from '../../utils/project-ui';
import IterationDrillDown from './IterationDrillDown';
import { classifyWorkStatus, isIssueOpen } from './ProjectOverviewTab';
import {
  CreateMilestoneModal,
  CreateSprintModal,
  DeleteSprintDialog,
  EditSprintModal,
} from './SprintModals';

interface ProjectSprintsTabProps {
  projectId: string;
  isWaterfall: boolean;
  sprints: Sprint[];
  milestones: Milestone[];
  modules: ProjectModule[];
  issues: Issue[];
  testCases: TestCase[];
  statuses: ProjectMetaOption[];
  members: TenantUser[];
  selectedIterationId: string | null;
  onSelectIteration: (id: string | null, label: string | null) => void;
  canManage?: boolean;
}

export default function ProjectSprintsTab({
  projectId,
  isWaterfall,
  sprints,
  milestones,
  modules,
  issues,
  testCases,
  statuses,
  members,
  selectedIterationId,
  onSelectIteration,
  canManage = false,
}: ProjectSprintsTabProps) {
  const [search, setSearch] = useState('');
  const [createSprintOpen, setCreateSprintOpen] = useState(false);
  const [createMilestoneOpen, setCreateMilestoneOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<Sprint | null>(null);
  const [deletingSprint, setDeletingSprint] = useState<Sprint | null>(null);

  const selectedSprint = useMemo(
    () => (!isWaterfall && selectedIterationId ? sprints.find((s) => s.id === selectedIterationId) ?? null : null),
    [isWaterfall, selectedIterationId, sprints],
  );

  const selectedMilestone = useMemo(
    () => (isWaterfall && selectedIterationId ? milestones.find((m) => m.id === selectedIterationId) ?? null : null),
    [isWaterfall, selectedIterationId, milestones],
  );

  const items = isWaterfall ? milestones : sprints;

  const stats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let planned = 0;
    for (const item of items) {
      const bucket = classifyWorkStatus(item.status_name);
      if (bucket === 'completed') completed += 1;
      else if (bucket === 'in_progress') inProgress += 1;
      else planned += 1;
    }
    const total = items.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, planned, pct };
  }, [items]);

  const filteredSprints = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sprints;
    return sprints.filter(
      (s) =>
        s.sprint_name.toLowerCase().includes(q) ||
        (s.goal ?? '').toLowerCase().includes(q),
    );
  }, [sprints, search]);

  const filteredMilestones = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return milestones;
    return milestones.filter(
      (m) =>
        m.milestone_name.toLowerCase().includes(q) ||
        (m.description ?? '').toLowerCase().includes(q),
    );
  }, [milestones, search]);

  return (
    <Box>
      {selectedSprint || selectedMilestone ? (
        <IterationDrillDown
          projectId={projectId}
          isWaterfall={isWaterfall}
          sprint={selectedSprint}
          milestone={selectedMilestone}
          sprints={sprints}
          milestones={milestones}
          modules={modules}
          issues={issues}
          testCases={testCases}
          statuses={statuses}
          members={members}
          onBack={() => onSelectIteration(null, null)}
          onEditSprint={canManage && selectedSprint ? (sp) => setEditingSprint(sp) : undefined}
          canManage={canManage}
        />
      ) : (
        <Stack spacing={2.5}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <KpiStatCard
              icon={isWaterfall ? <LayersOutlinedIcon /> : <BoltOutlinedIcon />}
              iconBg={isWaterfall ? 'rgba(14, 165, 233, 0.14)' : 'rgba(91, 69, 245, 0.14)'}
              iconColor={isWaterfall ? '#0EA5E9' : '#5B45F5'}
              value={stats.total}
              label={isWaterfall ? 'Total Milestones' : 'Total Sprints'}
            />
            <KpiStatCard
              icon={<CheckCircleOutlineIcon />}
              iconBg="rgba(16, 185, 129, 0.14)"
              iconColor="#10B981"
              value={stats.completed}
              label="Completed"
            />
            <KpiStatCard
              icon={<PlayCircleOutlineIcon />}
              iconBg="rgba(59, 130, 246, 0.14)"
              iconColor="#3B82F6"
              value={stats.inProgress}
              label="In Progress"
            />
            <KpiStatCard
              icon={<HourglassEmptyOutlinedIcon />}
              iconBg="rgba(245, 158, 11, 0.14)"
              iconColor="#D97706"
              value={stats.planned}
              label="Planned"
            />
          </Box>

          <SectionCard>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                {isWaterfall ? 'Milestone Progress' : 'Sprint Progress'}
              </Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 600 }}>
                {stats.pct}% ({stats.completed} of {stats.total} completed)
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={stats.pct}
              sx={{
                height: 8,
                borderRadius: 4,
                bgcolor: 'rgba(148, 163, 184, 0.2)',
                '& .MuiLinearProgress-bar': { bgcolor: '#10B981', borderRadius: 4 },
              }}
            />
          </SectionCard>

          <SectionCard
            title={isWaterfall ? 'Milestones' : 'Sprints'}
            action={
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: 'center' }}>
                <TextField
                  size="small"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${isWaterfall ? 'milestones' : 'sprints'}...`}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{ width: { xs: '100%', sm: 240 } }}
                />
                {canManage && (
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<AddIcon fontSize="small" />}
                    onClick={() =>
                      isWaterfall ? setCreateMilestoneOpen(true) : setCreateSprintOpen(true)
                    }
                    sx={{
                      textTransform: 'none',
                      borderRadius: '8px',
                      bgcolor: '#5B45F5',
                      '&:hover': { bgcolor: '#4B36E0' },
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isWaterfall ? 'Create Milestone' : 'Create Sprint'}
                  </Button>
                )}
              </Stack>
            }
          >
            {items.length === 0 ? (
              <Typography sx={{ py: 4, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}>
                No {isWaterfall ? 'milestones' : 'sprints'} created for this project yet.
              </Typography>
            ) : !isWaterfall ? (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Sprint Name</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Duration</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Modules</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Test Cases</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Open Issues</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredSprints.map((sp, idx) => {
                      const modCount = modules.filter((m) => m.sprint_id === sp.id).length;
                      const tcCount = testCases.filter((tc) => tc.sprint_id === sp.id).length;
                      const openIss = issues.filter(
                        (i) => i.sprint_id === sp.id && isIssueOpen(i),
                      ).length;
                      return (
                        <TableRow
                          key={sp.id}
                          hover
                          onClick={() => onSelectIteration(sp.id, sp.sprint_name)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>{idx + 1}</TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                              {sp.sprint_name}
                            </Typography>
                            {sp.goal && (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>
                                {sp.goal}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 12.5 }}>
                              {formatShortDate(sp.start_date)} – {formatShortDate(sp.end_date)}
                            </Typography>
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              {calcDurationDays(sp.start_date, sp.end_date)}
                            </Typography>
                          </TableCell>
                          <TableCell align="center">{Math.max(modCount, sp.modules_count ?? 0)}</TableCell>
                          <TableCell align="center">{tcCount}</TableCell>
                          <TableCell align="center">{openIss}</TableCell>
                          <TableCell>
                            <StatusPill name={sp.status_name} fallback="Planned" />
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Tooltip title="View sprint details">
                              <IconButton
                                size="small"
                                onClick={() => onSelectIteration(sp.id, sp.sprint_name)}
                              >
                                <VisibilityOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            {canManage && (
                              <>
                                <Tooltip title="Edit sprint">
                                  <IconButton size="small" onClick={() => setEditingSprint(sp)}>
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Delete sprint">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() => setDeletingSprint(sp)}
                                  >
                                    <DeleteOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Milestone Name</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Duration</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Modules</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Test Cases</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Open Issues</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                      <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredMilestones.map((ms, idx) => {
                      const modCount = modules.filter((m) => m.milestone_id === ms.id).length;
                      const tcCount = testCases.filter((tc) => tc.milestone_id === ms.id).length;
                      const openIss = issues.filter(
                        (i) => i.milestone_id === ms.id && isIssueOpen(i),
                      ).length;
                      return (
                        <TableRow
                          key={ms.id}
                          hover
                          onClick={() => onSelectIteration(ms.id, ms.milestone_name)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>{idx + 1}</TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                              {ms.milestone_name}
                            </Typography>
                            {ms.description && (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>
                                {ms.description}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography sx={{ fontSize: 12.5 }}>
                              {formatShortDate(ms.planned_start_date)} – {formatShortDate(ms.planned_end_date)}
                            </Typography>
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              {calcDurationDays(ms.planned_start_date, ms.planned_end_date)}
                            </Typography>
                          </TableCell>
                          <TableCell align="center">{Math.max(modCount, ms.modules_count ?? 0)}</TableCell>
                          <TableCell align="center">{tcCount}</TableCell>
                          <TableCell align="center">{openIss}</TableCell>
                          <TableCell>
                            <StatusPill name={ms.status_name} fallback="Planned" />
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Tooltip title="View milestone details">
                              <IconButton
                                size="small"
                                onClick={() => onSelectIteration(ms.id, ms.milestone_name)}
                              >
                                <VisibilityOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>
        </Stack>
      )}

      <CreateSprintModal
        open={createSprintOpen}
        onClose={() => setCreateSprintOpen(false)}
        projectId={projectId}
        statuses={statuses}
      />
      <EditSprintModal
        sprint={editingSprint}
        onClose={() => setEditingSprint(null)}
        projectId={projectId}
        statuses={statuses}
        onUpdated={(updated) => {
          if (selectedIterationId === updated.id) {
            onSelectIteration(updated.id, updated.sprint_name);
          }
        }}
      />
      <DeleteSprintDialog
        sprint={deletingSprint}
        onClose={() => setDeletingSprint(null)}
        projectId={projectId}
        onDeleted={(deletedId) => {
          if (selectedIterationId === deletedId) {
            onSelectIteration(null, null);
          }
        }}
      />
      <CreateMilestoneModal
        open={createMilestoneOpen}
        onClose={() => setCreateMilestoneOpen(false)}
        projectId={projectId}
        statuses={statuses}
      />
    </Box>
  );
}
