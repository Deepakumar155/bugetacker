'use client';

import { useMemo, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ClearIcon from '@mui/icons-material/Clear';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutlined';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutlined';
import SearchIcon from '@mui/icons-material/Search';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import Pagination from '@/components/data-display/Pagination/Pagination';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { tenantRoute } from '@/lib/tenant-path';
import { useProjects } from '../hooks/useProjects';
import { useProjectMetaOptions } from '../hooks/useProjectMetaOptions';
import { useDeleteProject } from '../hooks/useDeleteProject';
import type { Project } from '../types/projects.types';
import { KpiStatCard } from '../utils/project-ui';
import ProjectsTable from './ProjectsTable';
import EditProjectModal from './EditProjectModal';

const EMPTY_PROJECTS: Project[] = [];

export default function ProjectsView() {
  const router = useRouter();
  const params = useParams();
  const tenantPath = (params?.tenantPath as string) || '';
  const toast = useToast();
  const { user, canAny } = useTenantPermissions();
  const slug = user?.tenantSlug || tenantPath.replace(/^admin-/, '');

  const canCreate = canAny(PERMISSIONS.projectsCreate);
  const canEdit = canAny(PERMISSIONS.projectsUpdate);
  const canDelete = canAny(PERMISSIONS.projectsDelete);

  const [search, setSearch] = useState('');
  const [methodologyFilter, setMethodologyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);

  const { data, isFetching, isError, refetch } = useProjects({
    page: 1,
    limit: 100,
    search: '',
    status: 'all',
  });
  const { data: meta } = useProjectMetaOptions();
  const deleteMutation = useDeleteProject();

  const allProjects = data?.items ?? EMPTY_PROJECTS;

  const kpis = useMemo(() => {
    let inProgress = 0;
    let completed = 0;
    let onHold = 0;
    for (const p of allProjects) {
      const s = (p.status_name || p.status || '').toLowerCase();
      if (s.includes('complete') || s.includes('done')) completed += 1;
      else if (s.includes('hold') || s.includes('pause')) onHold += 1;
      else if (s.includes('progress') || s.includes('active')) inProgress += 1;
    }
    return {
      total: data?.total ?? allProjects.length,
      inProgress,
      completed,
      onHold,
    };
  }, [allProjects, data?.total]);

  const methodologyOptions = useMemo(() => {
    if (meta?.methodologies?.length) return meta.methodologies.map((m) => m.name);
    return Array.from(new Set(allProjects.map((p) => p.methodology_name).filter(Boolean) as string[]));
  }, [meta?.methodologies, allProjects]);

  const statusOptions = useMemo(() => {
    if (meta?.statuses?.length) return meta.statuses.map((s) => s.name);
    return Array.from(new Set(allProjects.map((p) => p.status_name || p.status).filter(Boolean) as string[]));
  }, [meta?.statuses, allProjects]);

  const priorityOptions = useMemo(() => {
    if (meta?.priorities?.length) return meta.priorities.map((pr) => pr.name);
    return Array.from(new Set(allProjects.map((p) => p.priority_name).filter(Boolean) as string[]));
  }, [meta?.priorities, allProjects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.key} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (methodologyFilter !== 'all') {
        if ((p.methodology_name || '').toLowerCase() !== methodologyFilter.toLowerCase()) return false;
      }
      if (statusFilter !== 'all') {
        const pStatus = (p.status_name || p.status || '').toLowerCase();
        if (pStatus !== statusFilter.toLowerCase()) return false;
      }
      if (priorityFilter !== 'all') {
        if ((p.priority_name || '').toLowerCase() !== priorityFilter.toLowerCase()) return false;
      }
      return true;
    });
  }, [allProjects, search, methodologyFilter, statusFilter, priorityFilter]);

  const paginatedProjects = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, page, pageSize]);

  const hasFilters = Boolean(
    search.trim() || methodologyFilter !== 'all' || statusFilter !== 'all' || priorityFilter !== 'all',
  );

  const openProjectDetail = (p: Project) => {
    if (!slug) return;
    router.push(tenantRoute(slug, `projects/${p.id}`));
  };

  const confirmDelete = () => {
    if (!deletingProject) return;
    deleteMutation.mutate(deletingProject.id, {
      onSuccess: () => {
        toast.success(`Project "${deletingProject.name}" deleted`);
        setDeletingProject(null);
      },
      onError: (e) => {
        toast.error(getErrorMessage(e));
        setDeletingProject(null);
      },
    });
  };

  return (
    <PageContainer>
      <Box sx={{ display: 'grid', gap: 3 }}>
        {/* Header Bar */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75 }}>
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                bgcolor: 'rgba(91, 69, 245, 0.12)',
                color: '#5B45F5',
                border: '1px solid rgba(91, 69, 245, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <FolderOutlinedIcon />
            </Box>
            <Box>
              <Typography component="h1" sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
                Project Management
              </Typography>
              <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mt: 0.25 }}>
                Create and manage projects, sprints, modules and teams.
              </Typography>
            </Box>
          </Box>

          {canCreate && (
            <Button
              startIcon={<AddIcon />}
              onClick={() => router.push(tenantRoute(slug, 'projects/new'))}
              sx={{
                py: 1,
                px: 2.5,
                fontSize: 14,
                bgcolor: '#5B45F5',
                '&:hover': { bgcolor: '#4C38DC' },
              }}
            >
              Create Project
            </Button>
          )}
        </Box>

        {/* 4 KPI Stat Cards */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' } }}>
          <KpiStatCard
            icon={<FolderOutlinedIcon />}
            iconBg="rgba(91, 69, 245, 0.12)"
            iconColor="#5B45F5"
            value={kpis.total}
            label="Total Projects"
          />
          <KpiStatCard
            icon={<PlayCircleOutlineIcon />}
            iconBg="rgba(16, 185, 129, 0.12)"
            iconColor="#10B981"
            value={kpis.inProgress}
            label="In Progress"
          />
          <KpiStatCard
            icon={<CheckCircleOutlineIcon />}
            iconBg="rgba(59, 130, 246, 0.12)"
            iconColor="#3B82F6"
            value={kpis.completed}
            label="Completed"
          />
          <KpiStatCard
            icon={<PauseCircleOutlineIcon />}
            iconBg="rgba(245, 158, 11, 0.12)"
            iconColor="#F59E0B"
            value={kpis.onHold}
            label="On Hold"
          />
        </Box>

        {/* Filter Toolbar Card */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: '12px',
            bgcolor: 'background.paper',
            display: 'flex',
            gap: 1.5,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <TextField
            size="small"
            placeholder="Search project by name or code..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            sx={{ flex: '1 1 260px', minWidth: 200 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
          />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 500 }}>
              Methodology:
            </Typography>
            <FormControl size="small" sx={{ minWidth: 130 }}>
              <Select
                value={methodologyFilter}
                onChange={(e) => {
                  setMethodologyFilter(e.target.value as string);
                  setPage(1);
                }}
              >
                <MenuItem value="all">All</MenuItem>
                {methodologyOptions.map((m) => (
                  <MenuItem key={m} value={m}>
                    {m}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 500 }}>
              Status:
            </Typography>
            <FormControl size="small" sx={{ minWidth: 130 }}>
              <Select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as string);
                  setPage(1);
                }}
              >
                <MenuItem value="all">All</MenuItem>
                {statusOptions.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 500 }}>
              Priority:
            </Typography>
            <FormControl size="small" sx={{ minWidth: 115 }}>
              <Select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value as string);
                  setPage(1);
                }}
              >
                <MenuItem value="all">All</MenuItem>
                {priorityOptions.map((pr) => (
                  <MenuItem key={pr} value={pr}>
                    {pr}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          {hasFilters && (
            <MuiButton
              size="small"
              color="inherit"
              startIcon={<ClearIcon fontSize="small" />}
              onClick={() => {
                setSearch('');
                setMethodologyFilter('all');
                setStatusFilter('all');
                setPriorityFilter('all');
                setPage(1);
              }}
              sx={{ textTransform: 'none', fontSize: 12.5 }}
            >
              Clear
            </MuiButton>
          )}
        </Paper>

        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load projects.
          </Alert>
        )}

        {/* Table & Pagination */}
        <Box>
          <ProjectsTable
            projects={paginatedProjects}
            loading={isFetching}
            startIndex={(page - 1) * pageSize + 1}
            onSelectProject={openProjectDetail}
            onEditProject={canEdit ? (p) => setEditingProject(p) : undefined}
            onDeleteProject={canDelete ? (p) => setDeletingProject(p) : undefined}
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={filteredProjects.length}
            onPageChange={setPage}
            onPageSizeChange={(sz) => {
              setPageSize(sz);
              setPage(1);
            }}
          />
        </Box>
      </Box>

      {canEdit && (
        <EditProjectModal
          open={Boolean(editingProject)}
          project={editingProject}
          onClose={() => setEditingProject(null)}
        />
      )}

      <Dialog open={Boolean(deletingProject)} onClose={() => setDeletingProject(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: 16 }}>Delete Project</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Are you sure you want to delete <strong>{deletingProject?.name}</strong>? All sprints, modules, and project data will be permanently removed.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <MuiButton onClick={() => setDeletingProject(null)} disabled={deleteMutation.isPending}>
            Cancel
          </MuiButton>
          <MuiButton
            color="error"
            variant="contained"
            onClick={confirmDelete}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </MuiButton>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}
