'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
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
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExtensionOutlinedIcon from '@mui/icons-material/ExtensionOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import SearchIcon from '@mui/icons-material/Search';
import type { Issue } from '@/features/admin/issues/types/issues.types';
import type { TestCase } from '@/features/admin/test-management/types/test-management.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import type { Milestone, ProjectMetaOption, ProjectModule, Sprint } from '../../types/projects.types';
import { formatShortDate, KpiStatCard, SectionCard, StatusPill } from '../../utils/project-ui';
import { AddModuleModal, DeleteModuleDialog, EditModuleModal } from './ModuleModals';
import { classifyWorkStatus, isIssueOpen } from './ProjectOverviewTab';

interface ProjectModulesTabProps {
  projectId: string;
  isWaterfall: boolean;
  sprints: Sprint[];
  milestones: Milestone[];
  modules: ProjectModule[];
  issues: Issue[];
  testCases: TestCase[];
  statuses: ProjectMetaOption[];
  members: TenantUser[];
  canManage?: boolean;
}

export default function ProjectModulesTab({
  projectId,
  isWaterfall,
  sprints,
  milestones,
  modules,
  issues,
  testCases,
  statuses,
  members,
  canManage = false,
}: ProjectModulesTabProps) {
  const [search, setSearch] = useState('');
  const [iterationFilter, setIterationFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [editingMod, setEditingMod] = useState<ProjectModule | null>(null);
  const [deletingMod, setDeletingMod] = useState<ProjectModule | null>(null);

  const stats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    for (const mod of modules) {
      const bucket = classifyWorkStatus(mod.status_name);
      if (bucket === 'completed') completed += 1;
      else if (bucket === 'in_progress') inProgress += 1;
      else notStarted += 1;
    }
    const total = modules.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, notStarted, pct };
  }, [modules]);

  const statusChoices = useMemo(() => {
    const names = new Set<string>();
    for (const st of statuses) if (st.name) names.add(st.name);
    for (const m of modules) if (m.status_name) names.add(m.status_name);
    return Array.from(names);
  }, [statuses, modules]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((mod) => {
      if (iterationFilter !== 'all') {
        const refId = isWaterfall ? mod.milestone_id : mod.sprint_id;
        if (refId !== iterationFilter) return false;
      }
      if (statusFilter !== 'all') {
        if ((mod.status_name ?? '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      }
      if (q) {
        const hit =
          mod.module_name.toLowerCase().includes(q) ||
          (mod.module_code ?? '').toLowerCase().includes(q) ||
          (mod.description ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [modules, iterationFilter, statusFilter, isWaterfall, search]);

  const parentList = isWaterfall ? milestones : sprints;

  return (
    <Stack spacing={2.5}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiStatCard
          icon={<ExtensionOutlinedIcon />}
          iconBg="rgba(91, 69, 245, 0.14)"
          iconColor="#5B45F5"
          value={stats.total}
          label="Total Modules"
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
          iconBg="rgba(148, 163, 184, 0.2)"
          iconColor="#64748B"
          value={stats.notStarted}
          label="Not Started"
        />
      </Box>

      <SectionCard>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>Module Progress</Typography>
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
        title="Project Modules"
        action={
          canManage ? (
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
                whiteSpace: 'nowrap',
              }}
            >
              Add Module
            </Button>
          ) : undefined
        }
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.5}
          sx={{ mb: 2, alignItems: { md: 'center' } }}
        >
          <TextField
            size="small"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search module by name..."
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ flex: 1, minWidth: 220 }}
          />
          <TextField
            select
            size="small"
            label={isWaterfall ? 'Milestone' : 'Sprint'}
            value={iterationFilter}
            onChange={(e) => setIterationFilter(e.target.value)}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="all">All {isWaterfall ? 'Milestones' : 'Sprints'}</MenuItem>
            {parentList.map((item) => (
              <MenuItem key={item.id} value={item.id}>
                {'sprint_name' in item ? item.sprint_name : item.milestone_name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="all">All Statuses</MenuItem>
            {statusChoices.map((st) => (
              <MenuItem key={st} value={st}>
                {st}
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        {filteredModules.length === 0 ? (
          <Typography sx={{ py: 4, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}>
            {modules.length === 0
              ? 'No modules added to this project yet.'
              : 'No modules match the active filters.'}
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, width: 48 }}>#</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Module Name</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Description</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>
                    {isWaterfall ? 'Milestone' : 'Sprint'}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Test Cases</TableCell>
                  <TableCell sx={{ fontWeight: 700, textAlign: 'center' }}>Open Issues</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Created On</TableCell>
                  {canManage && (
                    <TableCell sx={{ fontWeight: 700, textAlign: 'right' }}>Actions</TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredModules.map((mod, idx) => {
                  const tcCount = testCases.filter((tc) => tc.project_module_id === mod.id).length;
                  const openIss = issues.filter(
                    (i) => i.project_module_id === mod.id && isIssueOpen(i),
                  ).length;
                  const parentLabel = mod.sprint_name || mod.milestone_name;

                  return (
                    <TableRow key={mod.id} hover>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                          {mod.module_name}
                        </Typography>
                        {mod.module_code && (
                          <Typography
                            sx={{ fontSize: 11.5, color: 'text.secondary', fontFamily: 'monospace' }}
                          >
                            {mod.module_code}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 240 }}>
                        <Typography sx={{ fontSize: 13, color: 'text.secondary' }} noWrap>
                          {mod.description || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {parentLabel ? (
                          <Chip
                            size="small"
                            label={parentLabel}
                            sx={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              bgcolor: 'rgba(91, 69, 245, 0.1)',
                              color: '#5B45F5',
                            }}
                          />
                        ) : (
                          '—'
                        )}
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

      <AddModuleModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        projectId={projectId}
        isWaterfall={isWaterfall}
        sprints={sprints}
        milestones={milestones}
        statuses={statuses}
        members={members}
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
    </Stack>
  );
}
