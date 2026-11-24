'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Tooltip from '@mui/material/Tooltip';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import DatePickerField from '@/components/ui/DatePickerField/DatePickerField';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import {
  getProjectSprints,
  getProjectMilestones,
  getProjectModules,
  createProjectSprint,
  updateProjectSprint,
  deleteProjectSprint,
  createProjectMilestone,
  createProjectModule,
  updateProjectModule,
  deleteProjectModule,
} from '@/api/projects.api';
import { getIssues } from '@/api/issues.api';
import { getTestCases } from '@/api/test-management.api';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useProjectMetaOptions } from '../hooks/useProjectMetaOptions';
import type { Project, Sprint, Milestone, ProjectModule } from '../types/projects.types';

type DrawerTab = 'overview' | 'bugs' | 'tests' | 'sprints' | 'milestones';

interface Props {
  project: Project | null;
  open: boolean;
  onClose: () => void;
  onEditProject?: (project: Project) => void;
}

function TabPanel({
  children,
  value,
  tabKey,
}: {
  children: React.ReactNode;
  value: DrawerTab;
  tabKey: DrawerTab;
}) {
  return value === tabKey ? <Box sx={{ pt: 2.5 }}>{children}</Box> : null;
}

export default function ProjectDetailDrawer({ project, open, onClose, onEditProject }: Props) {
  const { canAny } = useTenantPermissions();
  const canReadIssues = canAny(PERMISSIONS.issuesView);
  const canReadTestCases = canAny(PERMISSIONS.testCasesView);
  const canManagePlan = canAny(PERMISSIONS.projectsManage);

  const [tab, setTab] = useState<DrawerTab>('overview');
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useParams();
  const tenantPath = (params?.tenantPath as string) || '';

  const projectId = project?.id ?? '';
  const methodologyLower = (project?.methodology_name ?? '').toLowerCase();
  const isWaterfall =
    methodologyLower.includes('waterfall') ||
    methodologyLower.includes('milestone') ||
    methodologyLower.includes('phase');
  const isAgile = !isWaterfall;
  let resolvedTab: DrawerTab =
    tab === 'sprints' && !isAgile
      ? 'milestones'
      : tab === 'milestones' && !isWaterfall
        ? 'sprints'
        : tab;
  if (resolvedTab === 'bugs' && !canReadIssues) resolvedTab = 'overview';
  if (resolvedTab === 'tests' && !canReadTestCases) resolvedTab = 'overview';
  const { data: meta } = useProjectMetaOptions();
  const projectStatuses = meta?.statuses ?? [];

  // Queries for Bugs/Issues and Test Cases
  const { data: issuesData, isLoading: loadingIssues } = useQuery({
    queryKey: ['projects', projectId, 'issues'],
    queryFn: async () => {
      const res = await getIssues({ project_id: projectId });
      const d = res as Record<string, unknown>;
      return ((d.items ?? d.data ?? []) as any[]) ?? [];
    },
    enabled: Boolean(projectId) && open && canReadIssues,
  });
  const projectIssues = (issuesData ?? []) as any[];

  const { data: testCasesData, isLoading: loadingTestCases } = useQuery({
    queryKey: ['projects', projectId, 'test-cases'],
    queryFn: async () => {
      const res = await getTestCases({ project_id: projectId });
      const d = res as Record<string, unknown>;
      return ((d.items ?? d.data ?? []) as any[]) ?? [];
    },
    enabled: Boolean(projectId) && open && canReadTestCases,
  });
  const projectTestCases = (testCasesData ?? []) as any[];

  // Queries for Sprints, Milestones, Modules
  const { data: sprints = [], isLoading: loadingSprints } = useQuery({
    queryKey: ['projects', projectId, 'sprints'],
    queryFn: async () => {
      const res = await getProjectSprints(projectId);
      return (res as unknown as Sprint[]) ?? [];
    },
    enabled: Boolean(projectId) && open && isAgile,
  });

  const { data: milestones = [], isLoading: loadingMilestones } = useQuery({
    queryKey: ['projects', projectId, 'milestones'],
    queryFn: async () => {
      const res = await getProjectMilestones(projectId);
      return (res as unknown as Milestone[]) ?? [];
    },
    enabled: Boolean(projectId) && open && isWaterfall,
  });

  const { data: modules = [], isLoading: loadingModules } = useQuery({
    queryKey: ['projects', projectId, 'modules'],
    queryFn: async () => {
      const res = await getProjectModules(projectId);
      return (res as unknown as ProjectModule[]) ?? [];
    },
    enabled: Boolean(projectId) && open,
  });

  useEffect(() => {
    if (!open || !projectId) {
      setTab('overview');
      setShowAddSprint(false);
      setShowAddMilestone(false);
      setAddingModuleFor(null);
    }
  }, [open, projectId]);

  useEffect(() => {
    if (resolvedTab !== tab) {
      setTab(resolvedTab);
    }
  }, [resolvedTab, tab]);

  // Sprint Creation State
  const [showAddSprint, setShowAddSprint] = useState(false);
  const [sprintForm, setSprintForm] = useState({ sprint_name: '', goal: '', start_date: '', end_date: '' });
  const [sprintError, setSprintError] = useState('');

  const addSprintMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => createProjectSprint(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      toast.success('Sprint created successfully');
      setSprintForm({ sprint_name: '', goal: '', start_date: '', end_date: '' });
      setShowAddSprint(false);
      setSprintError('');
    },
    onError: (e) => setSprintError(getErrorMessage(e)),
  });

  // Sprint View / Edit / Delete State
  const [viewingSprint, setViewingSprint] = useState<Sprint | null>(null);
  const [editingSprint, setEditingSprint] = useState<Sprint | null>(null);
  const [editSprintForm, setEditSprintForm] = useState({
    sprint_name: '',
    goal: '',
    start_date: '',
    end_date: '',
    status_id: '',
  });
  const [editSprintError, setEditSprintError] = useState('');
  const [deletingSprint, setDeletingSprint] = useState<Sprint | null>(null);

  const openEditSprint = (s: Sprint) => {
    setEditingSprint(s);
    setEditSprintForm({
      sprint_name: s.sprint_name,
      goal: s.goal ?? '',
      start_date: s.start_date,
      end_date: s.end_date,
      status_id: s.status_id ?? projectStatuses[0]?.id ?? '',
    });
    setEditSprintError('');
  };

  const updateSprintMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      updateProjectSprint(projectId, id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
      const nextSprint = updated as unknown as Sprint;
      if (viewingSprint && nextSprint && viewingSprint.id === nextSprint.id) {
        setViewingSprint(nextSprint);
      }
      setEditingSprint(null);
      setEditSprintError('');
      toast.success('Sprint updated successfully');
    },
    onError: (e) => setEditSprintError(getErrorMessage(e)),
  });

  const deleteSprintMutation = useMutation({
    mutationFn: (id: string) => deleteProjectSprint(projectId, id),
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
      setDeletingSprint(null);
      if (viewingSprint?.id === deletedId) {
        setViewingSprint(null);
      }
      toast.success('Sprint deleted successfully');
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const handleUpdateSprint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSprint) return;
    if (!editSprintForm.sprint_name.trim()) {
      setEditSprintError('Sprint name is required');
      return;
    }
    if (!editSprintForm.start_date || !editSprintForm.end_date) {
      setEditSprintError('Start and end dates are required');
      return;
    }
    if (editSprintForm.end_date < editSprintForm.start_date) {
      setEditSprintError('End date cannot be earlier than start date');
      return;
    }
    setEditSprintError('');
    updateSprintMutation.mutate({
      id: editingSprint.id,
      data: {
        sprint_name: editSprintForm.sprint_name.trim(),
        goal: editSprintForm.goal.trim(),
        start_date: editSprintForm.start_date,
        end_date: editSprintForm.end_date,
        status_id: editSprintForm.status_id || undefined,
      },
    });
  };

  // Milestone Creation State
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [milestoneForm, setMilestoneForm] = useState({ milestone_name: '', description: '', planned_start_date: '', planned_end_date: '' });
  const [milestoneError, setMilestoneError] = useState('');

  const addMilestoneMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => createProjectMilestone(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
      toast.success('Milestone created successfully');
      setMilestoneForm({ milestone_name: '', description: '', planned_start_date: '', planned_end_date: '' });
      setShowAddMilestone(false);
      setMilestoneError('');
    },
    onError: (e) => setMilestoneError(getErrorMessage(e)),
  });

  // Nested Module Creation / Edit / Delete State
  const [addingModuleFor, setAddingModuleFor] = useState<{ kind: 'sprint' | 'milestone'; id: string } | null>(null);
  const [moduleForm, setModuleForm] = useState({ module_name: '', module_code: '', description: '' });
  const [moduleError, setModuleError] = useState('');
  const [editingModule, setEditingModule] = useState<ProjectModule | null>(null);
  const [editModuleForm, setEditModuleForm] = useState({
    module_code: '',
    module_name: '',
    description: '',
    status_id: '',
  });
  const [editModuleError, setEditModuleError] = useState('');
  const [deletingModule, setDeletingModule] = useState<ProjectModule | null>(null);

  const invalidateModuleRelatedQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
    queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
    queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
    queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
  };

  const addModuleMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => createProjectModule(projectId, data),
    onSuccess: () => {
      invalidateModuleRelatedQueries();
      toast.success('Module created successfully');
      setModuleForm({ module_name: '', module_code: '', description: '' });
      setAddingModuleFor(null);
      setModuleError('');
    },
    onError: (e) => setModuleError(getErrorMessage(e)),
  });

  const openEditModule = (m: ProjectModule) => {
    setEditingModule(m);
    setEditModuleForm({
      module_code: m.module_code ?? '',
      module_name: m.module_name,
      description: m.description ?? '',
      status_id: m.status_id ?? projectStatuses[0]?.id ?? '',
    });
    setEditModuleError('');
  };

  const updateModuleMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      updateProjectModule(projectId, id, data),
    onSuccess: () => {
      invalidateModuleRelatedQueries();
      setEditingModule(null);
      setEditModuleError('');
      toast.success('Module updated successfully');
    },
    onError: (e) => setEditModuleError(getErrorMessage(e)),
  });

  const deleteModuleMutation = useMutation({
    mutationFn: (id: string) => deleteProjectModule(projectId, id),
    onSuccess: () => {
      invalidateModuleRelatedQueries();
      setDeletingModule(null);
      toast.success('Module deleted successfully');
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const handleCreateSprint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprintForm.sprint_name.trim()) { setSprintError('Sprint name is required'); return; }
    if (!sprintForm.start_date || !sprintForm.end_date) { setSprintError('Start and end dates are required'); return; }
    if (sprintForm.end_date < sprintForm.start_date) { setSprintError('End date cannot be earlier than start date'); return; }
    setSprintError('');
    addSprintMutation.mutate({
      sprint_name: sprintForm.sprint_name.trim(),
      goal: sprintForm.goal.trim() || undefined,
      start_date: sprintForm.start_date,
      end_date: sprintForm.end_date,
    });
  };

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestoneForm.milestone_name.trim()) { setMilestoneError('Milestone name is required'); return; }
    if (!milestoneForm.planned_start_date || !milestoneForm.planned_end_date) { setMilestoneError('Planned start and end dates are required'); return; }
    if (milestoneForm.planned_end_date < milestoneForm.planned_start_date) { setMilestoneError('Planned end date cannot be earlier than planned start date'); return; }
    setMilestoneError('');
    addMilestoneMutation.mutate({
      milestone_name: milestoneForm.milestone_name.trim(),
      description: milestoneForm.description.trim() || undefined,
      planned_start_date: milestoneForm.planned_start_date,
      planned_end_date: milestoneForm.planned_end_date,
    });
  };

  const handleCreateModule = (
    e: React.FormEvent,
    kind: 'sprint' | 'milestone',
    parentId: string,
  ) => {
    e.preventDefault();
    if (!moduleForm.module_name.trim()) {
      setModuleError('Module name is required');
      return;
    }
    setModuleError('');
    addModuleMutation.mutate({
      ...(kind === 'sprint' ? { sprint_id: parentId } : { milestone_id: parentId }),
      module_name: moduleForm.module_name.trim(),
      module_code: moduleForm.module_code.trim() || undefined,
      description: moduleForm.description.trim() || undefined,
    });
  };

  const handleUpdateModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingModule) return;
    if (!editModuleForm.module_name.trim()) {
      setEditModuleError('Module name is required');
      return;
    }
    setEditModuleError('');
    updateModuleMutation.mutate({
      id: editingModule.id,
      data: {
        module_code: editModuleForm.module_code.trim() || null,
        module_name: editModuleForm.module_name.trim(),
        description: editModuleForm.description.trim() || null,
        status_id: editModuleForm.status_id || undefined,
      },
    });
  };

  const renderNestedModules = (
    kind: 'sprint' | 'milestone',
    parentId: string,
    parentModules: ProjectModule[],
  ) => {
    const isAddingHere = addingModuleFor?.kind === kind && addingModuleFor.id === parentId;

    return (
      <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
          <Typography
            sx={{
              fontSize: 12,
              fontWeight: 700,
              color: 'text.secondary',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            Modules ({parentModules.length})
          </Typography>
          {canManagePlan && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon fontSize="small" />}
              onClick={() => {
                if (isAddingHere) {
                  setAddingModuleFor(null);
                } else {
                  setModuleForm({ module_name: '', module_code: '', description: '' });
                  setModuleError('');
                  setAddingModuleFor({ kind, id: parentId });
                }
              }}
              sx={{ fontSize: 11, py: 0.25, px: 1, textTransform: 'none' }}
            >
              {isAddingHere ? 'Cancel' : 'Add Module'}
            </Button>
          )}
        </Box>

        {canManagePlan && isAddingHere && (
          <Paper variant="outlined" sx={{ p: 1.75, mb: 1.5, bgcolor: 'action.hover' }}>
            <Box
              component="form"
              onSubmit={(e) => handleCreateModule(e, kind, parentId)}
              sx={{ display: 'grid', gap: 1.25 }}
            >
              <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Create New Module</Typography>
              {moduleError && <Alert severity="error">{moduleError}</Alert>}
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 2fr' }}>
                <TextField
                  label="Module Code"
                  size="small"
                  placeholder="e.g. AUTH"
                  value={moduleForm.module_code}
                  onChange={(e) => setModuleForm((f) => ({ ...f, module_code: e.target.value }))}
                />
                <TextField
                  label="Module Name *"
                  size="small"
                  placeholder="e.g. Authentication & RBAC"
                  value={moduleForm.module_name}
                  onChange={(e) => setModuleForm((f) => ({ ...f, module_name: e.target.value }))}
                />
              </Box>
              <TextField
                label="Description"
                size="small"
                fullWidth
                multiline
                minRows={2}
                placeholder="Component scope and responsibilities..."
                value={moduleForm.description}
                onChange={(e) => setModuleForm((f) => ({ ...f, description: e.target.value }))}
              />
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  type="submit"
                  size="small"
                  variant="contained"
                  disabled={addModuleMutation.isPending}
                >
                  {addModuleMutation.isPending ? <CircularProgress size={16} /> : 'Save Module'}
                </Button>
                <Button size="small" variant="text" onClick={() => setAddingModuleFor(null)}>
                  Cancel
                </Button>
              </Box>
            </Box>
          </Paper>
        )}

        {loadingModules ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
            <CircularProgress size={18} />
          </Box>
        ) : parentModules.length === 0 ? (
          <Typography sx={{ fontSize: 12, color: 'text.secondary', fontStyle: 'italic' }}>
            No modules in this {kind} yet.
          </Typography>
        ) : (
          <Box sx={{ display: 'grid', gap: 0.75 }}>
            {parentModules.map((mod) => (
              <Box
                key={mod.id}
                sx={{
                  px: 1.25,
                  py: 0.9,
                  borderRadius: 1.25,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 13 }}>{mod.module_name}</Typography>
                    {mod.module_code && (
                      <Chip
                        label={mod.module_code}
                        size="small"
                        variant="outlined"
                        sx={{ height: 18, fontSize: 10, fontFamily: 'monospace' }}
                      />
                    )}
                    <Chip label={mod.status_name || 'In progress'} size="small" sx={{ height: 18, fontSize: 10 }} />
                  </Box>
                  {mod.description && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                      {mod.description}
                    </Typography>
                  )}
                </Box>
                {canManagePlan && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
                    <Tooltip title="Edit Module">
                      <IconButton
                        size="small"
                        aria-label={`Edit module ${mod.module_name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModule(mod);
                        }}
                      >
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete Module">
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Delete module ${mod.module_name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingModule(mod);
                        }}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 720 }, bgcolor: 'background.default' } } }}
    >
      {/* Header */}
      <Box sx={{ px: 3, py: 2.5, display: 'flex', alignItems: 'flex-start', gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontSize: 12, fontFamily: 'monospace' }}>
            {project?.project_code || project?.key || 'PROJECT'}
          </Typography>
          <Typography sx={{ fontWeight: 700, fontSize: 18, mt: 0.25 }}>
            {project?.project_name || project?.name || '—'}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            {project?.methodology_name && (
              <Chip label={project.methodology_name} size="small" color="primary" variant="outlined" />
            )}
            {project?.project_type_name && (
              <Chip label={project.project_type_name} size="small" variant="outlined" />
            )}
            {project?.priority_name && (
              <Chip label={`Priority: ${project.priority_name}`} size="small" />
            )}
            {project?.health_status && (
              <Chip
                label={`Health: ${project.health_status}`}
                size="small"
                color={project.health_status.toLowerCase() === 'on track' ? 'success' : 'warning'}
              />
            )}
            {canReadIssues && (
              <Chip
                label={`${project?.bugs_count ?? projectIssues.length} Bugs`}
                size="small"
                color={projectIssues.length ? 'error' : 'default'}
                variant="outlined"
                onClick={() => setTab('bugs')}
                sx={{ cursor: 'pointer', height: 24, fontSize: 11, fontWeight: 600 }}
              />
            )}
            {canReadTestCases && (
              <Chip
                label={`${project?.test_cases_count ?? projectTestCases.length} Tests`}
                size="small"
                color={projectTestCases.length ? 'primary' : 'default'}
                variant="outlined"
                onClick={() => setTab('tests')}
                sx={{ cursor: 'pointer', height: 24, fontSize: 11, fontWeight: 600 }}
              />
            )}
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
          {onEditProject && project && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() => onEditProject(project)}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              Edit Project
            </Button>
          )}
          <IconButton onClick={onClose} size="small" aria-label="Close project details">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', px: 3 }}>
        <Tabs
          value={resolvedTab}
          onChange={(_, v) => setTab(v as DrawerTab)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minHeight: 44 }}
        >
          <Tab value="overview" label="Overview" sx={{ fontSize: 13, minHeight: 44 }} />
          {canReadIssues && <Tab value="bugs" label={`Bugs (${projectIssues.length})`} sx={{ fontSize: 13, minHeight: 44 }} />}
          {canReadTestCases && <Tab value="tests" label={`Test Cases (${projectTestCases.length})`} sx={{ fontSize: 13, minHeight: 44 }} />}
          {isAgile && <Tab value="sprints" label={`Sprints (${sprints.length})`} sx={{ fontSize: 13, minHeight: 44 }} />}
          {isWaterfall && <Tab value="milestones" label={`Milestones (${milestones.length})`} sx={{ fontSize: 13, minHeight: 44 }} />}
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 3, pb: 4 }}>
        {/* Overview Tab */}
        <TabPanel value={resolvedTab} tabKey="overview">
          <Box sx={{ display: 'grid', gap: 2 }}>
            {/* Connected Work Quick Dashboard */}
            {(canReadIssues || canReadTestCases) && (
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider' }}>
                <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 1.5 }}>
                  Connected Project Work & Quality
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: canReadIssues && canReadTestCases ? 'repeat(2, 1fr)' : '1fr', gap: 1.5 }}>
                  {canReadIssues && (
                    <Box
                      onClick={() => setTab('bugs')}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        '&:hover': { borderColor: 'error.main', boxShadow: 1 },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600 }}>Bugs & Issues</Typography>
                        <Chip label={projectIssues.length} size="small" color="error" sx={{ height: 20, fontSize: 11 }} />
                      </Box>
                      <Typography sx={{ fontSize: 20, fontWeight: 700, mt: 0.5 }}>{projectIssues.length}</Typography>
                      <Typography sx={{ fontSize: 11, color: 'error.main', mt: 0.5, fontWeight: 500 }}>View bugs list →</Typography>
                    </Box>
                  )}

                  {canReadTestCases && (
                    <Box
                      onClick={() => setTab('tests')}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        '&:hover': { borderColor: 'primary.main', boxShadow: 1 },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600 }}>Test Cases</Typography>
                        <Chip label={projectTestCases.length} size="small" color="primary" sx={{ height: 20, fontSize: 11 }} />
                      </Box>
                      <Typography sx={{ fontSize: 20, fontWeight: 700, mt: 0.5 }}>{projectTestCases.length}</Typography>
                      <Typography sx={{ fontSize: 11, color: 'primary.main', mt: 0.5, fontWeight: 500 }}>View test cases →</Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            )}

            {[
              { label: 'Project Code', value: project?.project_code || project?.key },
              { label: 'Project Name', value: project?.project_name || project?.name },
              { label: 'Methodology', value: project?.methodology_name },
              { label: 'Project Type', value: project?.project_type_name },
              { label: 'Status', value: project?.status_name || project?.status },
              { label: 'Priority', value: project?.priority_name },
              { label: 'Owner / Manager', value: project?.project_owner_name },
              { label: 'Start Date', value: project?.start_date },
              { label: 'End Date', value: project?.end_date },
              { label: 'Budget', value: project?.budget != null ? `$${Number(project.budget).toLocaleString()}` : null },
              { label: 'Billing Type', value: project?.billing_type },
              { label: 'Created At', value: project?.createdAt ? new Date(project.createdAt).toLocaleString() : null },
            ].map(({ label, value }) => value ? (
              <Box key={label} sx={{ display: 'flex', gap: 2 }}>
                <Typography sx={{ width: 130, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{value}</Typography>
              </Box>
            ) : null)}

            {Boolean(project?.teams?.length) && (
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                <Typography sx={{ width: 130, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>Assigned Teams</Typography>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  {project?.teams?.map((t) => (
                    <Chip key={t.id} label={t.team_name} size="small" color="primary" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                  ))}
                </Box>
              </Box>
            )}

            {Boolean(project?.description) && (
              <>
                <Divider sx={{ my: 1 }} />
                <Box>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>Description</Typography>
                  <Typography sx={{ fontSize: 13.5, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
                    {project?.description}
                  </Typography>
                </Box>
              </>
            )}
          </Box>
        </TabPanel>

        {/* Bugs & Issues Tab */}
        <TabPanel value={resolvedTab} tabKey="bugs">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                Connected Bugs & Issues
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                All defects, bugs and tasks linked to project {project?.name}
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              component={Link}
              href={tenantPath ? `/${tenantPath}/issues` : '/issues'}
              startIcon={<LaunchOutlinedIcon sx={{ fontSize: 14 }} />}
              sx={{ fontSize: 12 }}
            >
              Open in Issues View
            </Button>
          </Box>

          {loadingIssues ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
          ) : projectIssues.length === 0 ? (
            <EmptyState
              title="No bugs or issues logged"
              description={`There are currently no bugs or issues connected to ${project?.name || 'this project'}.`}
            />
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Key</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Title</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Category</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Priority</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Created</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {projectIssues.map((issue) => (
                    <TableRow key={issue.id} hover>
                      <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600 }}>
                        {issue.key || issue.issue_key || '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>
                        {issue.title}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={issue.issue_category || 'BUG'}
                          size="small"
                          color={issue.issue_category === 'BUG' ? 'error' : 'default'}
                          variant="outlined"
                          sx={{ height: 20, fontSize: 10 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, textTransform: 'capitalize' }}>
                        {issue.priority || issue.priority_name || 'Medium'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={issue.status || issue.state_name || 'Open'}
                          size="small"
                          sx={{ height: 20, fontSize: 10 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {issue.created_at ? new Date(issue.created_at).toLocaleDateString() : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* Test Cases Tab */}
        <TabPanel value={resolvedTab} tabKey="tests">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                Connected Test Cases
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                All test specifications linked to project {project?.name}
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              component={Link}
              href={tenantPath ? `/${tenantPath}/test-management` : '/test-management'}
              startIcon={<LaunchOutlinedIcon sx={{ fontSize: 14 }} />}
              sx={{ fontSize: 12 }}
            >
              Open in Test Management
            </Button>
          </Box>

          {loadingTestCases ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
          ) : projectTestCases.length === 0 ? (
            <EmptyState
              title="No test cases defined"
              description={`There are currently no test cases connected to ${project?.name || 'this project'}.`}
            />
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Case ID</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Title</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>{isWaterfall ? 'Milestone' : 'Sprint'}</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Module</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Priority</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Type</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Created</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {projectTestCases.map((tc) => (
                    <TableRow key={tc.id} hover>
                      <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600 }}>
                        {tc.case_key || tc.id?.slice(0, 8)}
                      </TableCell>
                      <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>
                        {tc.title}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {(isWaterfall ? tc.milestone_name : tc.sprint_name) || '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {tc.module_name || '—'}
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, textTransform: 'capitalize' }}>
                        {tc.priority_name || tc.priority || 'Medium'}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={tc.execution_type_name || tc.test_type || 'MANUAL'}
                          size="small"
                          variant="outlined"
                          sx={{ height: 20, fontSize: 10 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={tc.is_active !== false ? 'Active' : 'Inactive'}
                          size="small"
                          color={tc.is_active !== false ? 'success' : 'default'}
                          sx={{ height: 20, fontSize: 10 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {tc.created_at ? new Date(tc.created_at).toLocaleDateString() : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* Sprints Tab */}
        {isAgile && (
        <TabPanel value={resolvedTab} tabKey="sprints">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Project Sprints (Agile)
            </Typography>
            {canManagePlan && (
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setShowAddSprint(!showAddSprint)}
              >
                {showAddSprint ? 'Cancel' : 'New Sprint'}
              </Button>
            )}
          </Box>

          {canManagePlan && showAddSprint && (
            <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: 'action.hover' }}>
              <Box component="form" onSubmit={handleCreateSprint} sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Create New Sprint</Typography>
                {sprintError && <Alert severity="error">{sprintError}</Alert>}
                <TextField
                  label="Sprint Name *"
                  size="small"
                  fullWidth
                  placeholder="e.g. Sprint 1 - MVP Setup"
                  value={sprintForm.sprint_name}
                  onChange={(e) => setSprintForm((f) => ({ ...f, sprint_name: e.target.value }))}
                />
                <TextField
                  label="Sprint Goal"
                  size="small"
                  fullWidth
                  multiline
                  minRows={2}
                  placeholder="Primary objective of this sprint..."
                  value={sprintForm.goal}
                  onChange={(e) => setSprintForm((f) => ({ ...f, goal: e.target.value }))}
                />
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
                  <DatePickerField
                    label="Start Date *"
                    value={sprintForm.start_date}
                    onChange={(val) => setSprintForm((f) => ({ ...f, start_date: val }))}
                  />
                  <DatePickerField
                    label="End Date *"
                    value={sprintForm.end_date}
                    minDate={sprintForm.start_date || undefined}
                    onChange={(val) => setSprintForm((f) => ({ ...f, end_date: val }))}
                  />
                </Box>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={addSprintMutation.isPending}
                  sx={{ alignSelf: 'flex-start', mt: 1 }}
                >
                  {addSprintMutation.isPending ? <CircularProgress size={20} /> : 'Save Sprint'}
                </Button>
              </Box>
            </Paper>
          )}

          {loadingSprints ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
          ) : sprints.length === 0 ? (
            <Typography sx={{ color: 'text.secondary', fontSize: 13, py: 2 }}>
              {canManagePlan
                ? 'No sprints created yet. Click "New Sprint" to plan your first iteration and add modules inside it.'
                : 'No sprints created yet.'}
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              {sprints.map((s) => {
                const sprintModules = modules.filter((mod) => mod.sprint_id === s.id);
                return (
                  <Paper key={s.id} variant="outlined" sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5 }}>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography
                            onClick={() => setViewingSprint(s)}
                            sx={{
                              fontWeight: 700,
                              fontSize: 14,
                              cursor: 'pointer',
                              '&:hover': { color: 'primary.main', textDecoration: 'underline' },
                            }}
                          >
                            {s.sprint_name}
                          </Typography>
                          <Chip label={s.status_name || 'Not started'} size="small" sx={{ height: 20, fontSize: 10.5 }} />
                          <Chip
                            label={`${sprintModules.length} module${sprintModules.length === 1 ? '' : 's'}`}
                            size="small"
                            color="primary"
                            variant="outlined"
                            sx={{ height: 20, fontSize: 10.5 }}
                          />
                          {(s.issues_count ?? 0) > 0 && (
                            <Chip
                              label={`${s.issues_count} issue${s.issues_count === 1 ? '' : 's'}`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: 10.5 }}
                            />
                          )}
                        </Box>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>
                          {s.start_date} to {s.end_date}
                        </Typography>
                        {s.goal && (
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.5 }}>
                            {s.goal}
                          </Typography>
                        )}
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        <Tooltip title="View Details">
                          <IconButton
                            size="small"
                            aria-label="View sprint details"
                            onClick={() => setViewingSprint(s)}
                          >
                            <VisibilityOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        {canManagePlan && (
                          <>
                            <Tooltip title="Edit Sprint">
                              <IconButton
                                size="small"
                                aria-label="Edit sprint"
                                onClick={() => openEditSprint(s)}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete Sprint">
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Delete sprint"
                                onClick={() => setDeletingSprint(s)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </Box>
                    </Box>

                    {renderNestedModules('sprint', s.id, sprintModules)}
                  </Paper>
                );
              })}
            </Box>
          )}
        </TabPanel>
        )}

        {/* Milestones Tab */}
        {isWaterfall && (
        <TabPanel value={resolvedTab} tabKey="milestones">
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Project Milestones (Waterfall)
            </Typography>
            {canManagePlan && (
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setShowAddMilestone(!showAddMilestone)}
              >
                {showAddMilestone ? 'Cancel' : 'New Milestone'}
              </Button>
            )}
          </Box>

          {canManagePlan && showAddMilestone && (
            <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: 'action.hover' }}>
              <Box component="form" onSubmit={handleCreateMilestone} sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Create New Milestone</Typography>
                {milestoneError && <Alert severity="error">{milestoneError}</Alert>}
                <TextField
                  label="Milestone Name *"
                  size="small"
                  fullWidth
                  placeholder="e.g. Phase 1: Architecture Signoff"
                  value={milestoneForm.milestone_name}
                  onChange={(e) => setMilestoneForm((f) => ({ ...f, milestone_name: e.target.value }))}
                />
                <TextField
                  label="Description"
                  size="small"
                  fullWidth
                  multiline
                  minRows={2}
                  placeholder="Milestone deliverables and criteria..."
                  value={milestoneForm.description}
                  onChange={(e) => setMilestoneForm((f) => ({ ...f, description: e.target.value }))}
                />
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
                  <DatePickerField
                    label="Planned Start *"
                    value={milestoneForm.planned_start_date}
                    onChange={(val) => setMilestoneForm((f) => ({ ...f, planned_start_date: val }))}
                  />
                  <DatePickerField
                    label="Planned End *"
                    value={milestoneForm.planned_end_date}
                    minDate={milestoneForm.planned_start_date || undefined}
                    onChange={(val) => setMilestoneForm((f) => ({ ...f, planned_end_date: val }))}
                  />
                </Box>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={addMilestoneMutation.isPending}
                  sx={{ alignSelf: 'flex-start', mt: 1 }}
                >
                  {addMilestoneMutation.isPending ? <CircularProgress size={20} /> : 'Save Milestone'}
                </Button>
              </Box>
            </Paper>
          )}

          {loadingMilestones ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
          ) : milestones.length === 0 ? (
            <Typography sx={{ color: 'text.secondary', fontSize: 13, py: 2 }}>
              {canManagePlan
                ? 'No milestones defined yet. Click "New Milestone" to define project phases and add modules inside them.'
                : 'No milestones defined yet.'}
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 2 }}>
              {milestones.map((m) => {
                const milestoneModules = modules.filter((mod) => mod.milestone_id === m.id);
                return (
                  <Paper key={m.id} variant="outlined" sx={{ p: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5 }}>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{m.milestone_name}</Typography>
                          <Chip label={m.status_name || 'Planned'} size="small" sx={{ height: 20, fontSize: 10.5 }} />
                          <Chip
                            label={`${milestoneModules.length} module${milestoneModules.length === 1 ? '' : 's'}`}
                            size="small"
                            color="primary"
                            variant="outlined"
                            sx={{ height: 20, fontSize: 10.5 }}
                          />
                        </Box>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>
                          {m.planned_start_date} to {m.planned_end_date}
                        </Typography>
                        {m.description && (
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.5 }}>
                            {m.description}
                          </Typography>
                        )}
                      </Box>
                    </Box>

                    {renderNestedModules('milestone', m.id, milestoneModules)}
                  </Paper>
                );
              })}
            </Box>
          )}
        </TabPanel>
        )}
      </Box>

      {/* Sprint Details Dialog */}
      <Dialog
        open={Boolean(viewingSprint)}
        onClose={() => setViewingSprint(null)}
        fullWidth
        maxWidth="sm"
      >
        {viewingSprint && (() => {
          const [sy, sm, sd] = viewingSprint.start_date.split('-').map(Number);
          const [ey, em, ed] = viewingSprint.end_date.split('-').map(Number);
          const durationDays = Math.max(
            1,
            Math.round((new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime()) / 86400000) + 1,
          );
          const sprintIssues = projectIssues.filter((i) => i.sprint_id === viewingSprint.id);
          const sprintModules = modules.filter((m) => m.sprint_id === viewingSprint.id);

          return (
            <>
              <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: 17 }}>{viewingSprint.sprint_name}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                    {project?.name} ({project?.key})
                  </Typography>
                </Box>
                <Chip label={viewingSprint.status_name || 'Not started'} size="small" color="primary" variant="outlined" />
              </DialogTitle>
              <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 1.5,
                    p: 1.75,
                    borderRadius: 1.5,
                    bgcolor: 'action.hover',
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                      Timeline
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      {viewingSprint.start_date} to {viewingSprint.end_date}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                      Duration
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      {durationDays} day{durationDays === 1 ? '' : 's'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                      Created By
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                      {viewingSprint.created_by_name || 'Admin'}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                      Created At
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                      {viewingSprint.created_at ? new Date(viewingSprint.created_at).toLocaleDateString() : '—'}
                    </Typography>
                  </Box>
                </Box>

                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary', mb: 0.5 }}>
                    Sprint Goal
                  </Typography>
                  <Typography sx={{ fontSize: 13.5, color: viewingSprint.goal ? 'text.primary' : 'text.secondary', fontStyle: viewingSprint.goal ? 'normal' : 'italic', whiteSpace: 'pre-wrap' }}>
                    {viewingSprint.goal || 'No sprint goal provided.'}
                  </Typography>
                </Box>

                <Divider />

                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
                    Modules ({sprintModules.length})
                  </Typography>
                  {sprintModules.length === 0 ? (
                    <Typography sx={{ fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>
                      No modules added to this sprint yet.
                    </Typography>
                  ) : (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                      {sprintModules.map((mod) => (
                        <Chip
                          key={mod.id}
                          label={mod.module_code ? `${mod.module_name} (${mod.module_code})` : mod.module_name}
                          size="small"
                          variant="outlined"
                          color="primary"
                        />
                      ))}
                    </Box>
                  )}
                </Box>

                {canReadIssues && (
                  <>
                    <Divider />

                    <Box>
                      <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
                        Linked Bugs &amp; Issues ({sprintIssues.length})
                      </Typography>
                      {sprintIssues.length === 0 ? (
                        <Typography sx={{ fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>
                          No bugs or issues are assigned to this sprint yet.
                        </Typography>
                      ) : (
                        <TableContainer component={Paper} variant="outlined">
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Key</TableCell>
                                <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Title</TableCell>
                                <TableCell sx={{ fontWeight: 600, fontSize: 11 }}>Status</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {sprintIssues.map((issue) => (
                                <TableRow key={issue.id}>
                                  <TableCell sx={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600 }}>
                                    {issue.issue_key || issue.key || '—'}
                                  </TableCell>
                                  <TableCell sx={{ fontSize: 12.5 }}>{issue.title}</TableCell>
                                  <TableCell>
                                    <Chip label={issue.status_name || issue.status || 'Open'} size="small" sx={{ height: 20, fontSize: 10 }} />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      )}
                    </Box>
                  </>
                )}
              </DialogContent>
              <DialogActions sx={{ px: 3, py: 2, justifyContent: canManagePlan ? 'space-between' : 'flex-end' }}>
                {canManagePlan && (
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditOutlinedIcon />}
                      onClick={() => openEditSprint(viewingSprint)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteOutlineIcon />}
                      onClick={() => setDeletingSprint(viewingSprint)}
                    >
                      Delete
                    </Button>
                  </Box>
                )}
                <Button size="small" variant="contained" onClick={() => setViewingSprint(null)}>
                  Close
                </Button>
              </DialogActions>
            </>
          );
        })()}
      </Dialog>

      {/* Edit Sprint Dialog */}
      <Dialog
        open={Boolean(editingSprint)}
        onClose={() => setEditingSprint(null)}
        fullWidth
        maxWidth="sm"
        disableEnforceFocus
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: 17 }}>Edit Sprint</DialogTitle>
        <Box component="form" onSubmit={handleUpdateSprint}>
          <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
            {editSprintError && <Alert severity="error">{editSprintError}</Alert>}
            <TextField
              label="Sprint Name *"
              size="small"
              fullWidth
              value={editSprintForm.sprint_name}
              onChange={(e) => setEditSprintForm((f) => ({ ...f, sprint_name: e.target.value }))}
            />
            <TextField
              label="Sprint Goal"
              size="small"
              fullWidth
              multiline
              minRows={2}
              value={editSprintForm.goal}
              onChange={(e) => setEditSprintForm((f) => ({ ...f, goal: e.target.value }))}
            />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
              <DatePickerField
                label="Start Date *"
                value={editSprintForm.start_date}
                onChange={(val) => setEditSprintForm((f) => ({ ...f, start_date: val }))}
              />
              <DatePickerField
                label="End Date *"
                value={editSprintForm.end_date}
                minDate={editSprintForm.start_date || undefined}
                onChange={(val) => setEditSprintForm((f) => ({ ...f, end_date: val }))}
              />
            </Box>
            <FormControl size="small" fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={editSprintForm.status_id}
                onChange={(e) => setEditSprintForm((f) => ({ ...f, status_id: e.target.value }))}
              >
                {projectStatuses.map((st) => (
                  <MenuItem key={st.id} value={st.id}>
                    {st.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button size="small" variant="outlined" onClick={() => setEditingSprint(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="small"
              variant="contained"
              disabled={updateSprintMutation.isPending}
            >
              {updateSprintMutation.isPending ? <CircularProgress size={18} /> : 'Save Changes'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Delete Sprint Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingSprint)}
        onClose={() => setDeletingSprint(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: 17 }}>Delete Sprint</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 14, mb: 1 }}>
            Are you sure you want to delete <strong>{deletingSprint?.sprint_name}</strong>?
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            This removes the sprint permanently. Any modules inside it will be removed, and linked bugs or issues will safely move back to the Backlog (<em>No Sprint</em>).
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button size="small" variant="outlined" onClick={() => setDeletingSprint(null)}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            disabled={deleteSprintMutation.isPending}
            onClick={() => deletingSprint && deleteSprintMutation.mutate(deletingSprint.id)}
          >
            {deleteSprintMutation.isPending ? <CircularProgress size={18} /> : 'Delete Sprint'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Module Dialog */}
      <Dialog
        open={Boolean(editingModule)}
        onClose={() => setEditingModule(null)}
        fullWidth
        maxWidth="sm"
        disableEnforceFocus
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: 17 }}>Edit Module</DialogTitle>
        <Box component="form" onSubmit={handleUpdateModule}>
          <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
            {editModuleError && <Alert severity="error">{editModuleError}</Alert>}
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 2fr' }}>
              <TextField
                label="Module Code"
                size="small"
                placeholder="e.g. AUTH"
                value={editModuleForm.module_code}
                onChange={(e) => setEditModuleForm((f) => ({ ...f, module_code: e.target.value }))}
              />
              <TextField
                label="Module Name *"
                size="small"
                value={editModuleForm.module_name}
                onChange={(e) => setEditModuleForm((f) => ({ ...f, module_name: e.target.value }))}
              />
            </Box>
            <TextField
              label="Description"
              size="small"
              fullWidth
              multiline
              minRows={2}
              value={editModuleForm.description}
              onChange={(e) => setEditModuleForm((f) => ({ ...f, description: e.target.value }))}
            />
            <FormControl size="small" fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={editModuleForm.status_id}
                onChange={(e) => setEditModuleForm((f) => ({ ...f, status_id: e.target.value }))}
              >
                {projectStatuses.map((st) => (
                  <MenuItem key={st.id} value={st.id}>
                    {st.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button size="small" variant="outlined" onClick={() => setEditingModule(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="small"
              variant="contained"
              disabled={updateModuleMutation.isPending}
            >
              {updateModuleMutation.isPending ? <CircularProgress size={18} /> : 'Save Changes'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Delete Module Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingModule)}
        onClose={() => setDeletingModule(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: 17 }}>Delete Module</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 14, mb: 1 }}>
            Are you sure you want to delete <strong>{deletingModule?.module_name}</strong>?
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            This removes the module permanently. Any linked bugs or test suites will safely remain with no module assigned.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button size="small" variant="outlined" onClick={() => setDeletingModule(null)}>
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            disabled={deleteModuleMutation.isPending}
            onClick={() => deletingModule && deleteModuleMutation.mutate(deletingModule.id)}
          >
            {deleteModuleMutation.isPending ? <CircularProgress size={18} /> : 'Delete Module'}
          </Button>
        </DialogActions>
      </Dialog>
    </Drawer>
  );
}
