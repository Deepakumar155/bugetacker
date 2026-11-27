'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import ChecklistIcon from '@mui/icons-material/Checklist';
import SelectAllIcon from '@mui/icons-material/SelectAll';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { PERMISSIONS, userHasJobPermission } from '@/lib/permissions';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useUsers } from '@/features/admin/users/hooks/useUsers';
import { useTeams } from '@/features/admin/teams/hooks/useTeams';
import { useCreateTestRun } from '../hooks/useRunMutations';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import RunCasePicker from './RunCasePicker';
import type { TestRun } from '../types/test-management.types';
import type { Project } from '@/features/admin/projects/types/projects.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';

const ENVIRONMENTS = ['Staging', 'Production', 'QA', 'Development'];
const EMPTY_PROJECTS: Project[] = [];
const EMPTY_USERS: TenantUser[] = [];
const EMPTY_IDS: string[] = [];

type CaseScopeMode = 'CUSTOM' | 'ALL';

interface Props {
  projectId?: string;
  initialSprintId?: string;
  initialMilestoneId?: string;
  initialModuleId?: string;
  initialSelectedCaseIds?: string[];
  open: boolean;
  onClose: () => void;
  onCreated?: (run: TestRun) => void;
}

export default function CreateTestRunModal({
  projectId,
  initialSprintId = '',
  initialMilestoneId = '',
  initialModuleId = '',
  initialSelectedCaseIds = EMPTY_IDS,
  open,
  onClose,
  onCreated,
}: Props) {
  const toast = useToast();
  const mutation = useCreateTestRun();

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: open },
  );
  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'active' },
    { enabled: open },
  );
  const { data: teamsList = [] } = useTeams(undefined, { enabled: open });
  const projects = projectsData?.items ?? EMPTY_PROJECTS;
  const users = usersData?.items ?? EMPTY_USERS;

  const [form, setForm] = useState({
    project_id: projectId || '',
    sprint_id: initialSprintId || '',
    milestone_id: initialMilestoneId || '',
    project_module_id: initialModuleId || '',
    name: '',
    description: '',
    environment: 'Staging',
    assigned_to_user_id: '',
  });
  const [scopeMode, setScopeMode] = useState<CaseScopeMode>('CUSTOM');
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>(initialSelectedCaseIds);
  const [projectTotalCases, setProjectTotalCases] = useState<number>(0);
  const [error, setError] = useState('');

  const handleTotalLoaded = useCallback((count: number) => {
    setProjectTotalCases(count);
  }, []);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open) return;

    if (justOpened) {
      setForm({
        project_id: projectId || projects[0]?.id || '',
        sprint_id: initialSprintId || '',
        milestone_id: initialMilestoneId || '',
        project_module_id: initialModuleId || '',
        name: '',
        description: '',
        environment: 'Staging',
        assigned_to_user_id: '',
      });
      setScopeMode('CUSTOM');
      setSelectedCaseIds(initialSelectedCaseIds.length > 0 ? [...initialSelectedCaseIds] : []);
      setError('');
      return;
    }

    if (!form.project_id && (projectId || projects.length > 0)) {
      setForm((prev) => ({
        ...prev,
        project_id: projectId || projects[0]?.id || '',
      }));
    }
  }, [
    open,
    projectId,
    initialSprintId,
    initialMilestoneId,
    initialModuleId,
    initialSelectedCaseIds,
    projects,
    form.project_id,
  ]);

  const selectedProject = projects.find((p) => p.id === form.project_id);
  const isWaterfall = isWaterfallMethodology(selectedProject?.methodology_name);
  const hierarchy = useProjectHierarchy(form.project_id || undefined, {
    enabled: open && Boolean(form.project_id),
  });

  const scopedModules = useMemo(() => {
    if (!form.project_id) return [];
    if (isWaterfall) {
      return form.milestone_id
        ? hierarchy.modules.filter((m) => m.milestone_id === form.milestone_id)
        : hierarchy.modules;
    }
    return form.sprint_id
      ? hierarchy.modules.filter((m) => m.sprint_id === form.sprint_id)
      : hierarchy.modules;
  }, [form.project_id, isWaterfall, form.sprint_id, form.milestone_id, hierarchy.modules]);

  const handleClose = () => {
    setError('');
    mutation.reset();
    onClose();
  };

  const handleProjectChange = (nextProjectId: string) => {
    setForm((f) => ({
      ...f,
      project_id: nextProjectId,
      sprint_id: '',
      milestone_id: '',
      project_module_id: '',
      assigned_to_user_id: '',
    }));
    setSelectedCaseIds([]);
    setProjectTotalCases(0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.project_id) {
      setError('Project is required to create a test run');
      return;
    }
    if (!form.name.trim()) {
      setError('Test run name is required');
      return;
    }
    if (scopeMode === 'CUSTOM' && selectedCaseIds.length === 0) {
      setError('Select at least one test case or switch to "All Project Cases"');
      return;
    }
    setError('');
    mutation.mutate(
      {
        project_id: form.project_id,
        sprint_id: !isWaterfall && form.sprint_id ? form.sprint_id : undefined,
        milestone_id: isWaterfall && form.milestone_id ? form.milestone_id : undefined,
        project_module_id: form.project_module_id || undefined,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        environment: form.environment.trim() || 'Staging',
        assigned_to_user_id: form.assigned_to_user_id || undefined,
        include_all_cases: scopeMode === 'ALL',
        test_case_ids: scopeMode === 'CUSTOM' ? selectedCaseIds : undefined,
      },
      {
        onSuccess: (created) => {
          toast.success(`Test run "${form.name}" created`);
          onCreated?.(created as TestRun);
          handleClose();
        },
        onError: (err) => {
          const msg = getErrorMessage(err);
          setError(msg);
          toast.error(msg);
        },
      },
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title="Create Test Run" width={720}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <FormControl size="small" fullWidth required>
            <InputLabel>Project</InputLabel>
            <Select
              label="Project"
              value={form.project_id}
              onChange={(e) => handleProjectChange(e.target.value as string)}
            >
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name} {p.key ? `(${p.key})` : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            label="Run Name *"
            fullWidth
            size="small"
            placeholder="e.g. Sprint 24 Regression"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </Box>

        {/* Scope Context: Sprint/Milestone & Primary Module */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          {isWaterfall ? (
            <FormControl size="small" fullWidth disabled={!form.project_id}>
              <InputLabel shrink>Milestone (Optional)</InputLabel>
              <Select
                displayEmpty
                notched
                label="Milestone (Optional)"
                value={form.milestone_id}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    milestone_id: e.target.value as string,
                    project_module_id: '',
                  }))
                }
              >
                <MenuItem value="">
                  <em>Any Milestone</em>
                </MenuItem>
                {hierarchy.milestones.map((ms) => (
                  <MenuItem key={ms.id} value={ms.id}>
                    {ms.milestone_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          ) : (
            <FormControl size="small" fullWidth disabled={!form.project_id}>
              <InputLabel shrink>Sprint (Optional)</InputLabel>
              <Select
                displayEmpty
                notched
                label="Sprint (Optional)"
                value={form.sprint_id}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    sprint_id: e.target.value as string,
                    project_module_id: '',
                  }))
                }
              >
                <MenuItem value="">
                  <em>Any Sprint</em>
                </MenuItem>
                {hierarchy.sprints.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.sprint_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          <FormControl size="small" fullWidth disabled={!form.project_id}>
            <InputLabel shrink>Module (Optional)</InputLabel>
            <Select
              displayEmpty
              notched
              label="Module (Optional)"
              value={form.project_module_id}
              onChange={(e) =>
                setForm((f) => ({ ...f, project_module_id: e.target.value as string }))
              }
            >
              <MenuItem value="">
                <em>All / Multi-Module</em>
              </MenuItem>
              {scopedModules.map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.module_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Environment</InputLabel>
            <Select
              label="Environment"
              value={form.environment}
              onChange={(e) => setForm((f) => ({ ...f, environment: e.target.value as string }))}
            >
              {ENVIRONMENTS.map((env) => (
                <MenuItem key={env} value={env}>
                  {env}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Assign Runner</InputLabel>
            <Select
              label="Assign Runner"
              value={form.assigned_to_user_id}
              onChange={(e) =>
                setForm((f) => ({ ...f, assigned_to_user_id: e.target.value as string }))
              }
            >
              <MenuItem value="">
                <em>Unassigned</em>
              </MenuItem>
              {users
                .filter((u) => {
                  if (!userHasJobPermission(u, PERMISSIONS.testRunsExecute)) return false;
                  const selProj = projects.find((p) => p.id === form.project_id);
                  if (!selProj) return true;
                  const memberIds = new Set(selProj.team_member_ids ?? []);
                  if (selProj.project_owner_id) memberIds.add(selProj.project_owner_id);
                  const projTeamIds = new Set((selProj.teams ?? []).map((t) => t.team_id));
                  for (const t of teamsList) {
                    if (!projTeamIds.has(t.id)) continue;
                    for (const m of t.members ?? []) {
                      if (m?.user_id) memberIds.add(m.user_id);
                    }
                  }
                  return memberIds.has(u.id);
                })
                .map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {u.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Divider />

        {/* Test Cases Selection Scope */}
        <Box sx={{ display: 'grid', gap: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Box>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                Test Cases in This Run
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                Cherry-pick test cases across any sprint or module, or include every active case in the project
              </Typography>
            </Box>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={scopeMode}
              onChange={(_, val) => {
                if (val) setScopeMode(val as CaseScopeMode);
              }}
            >
              <ToggleButton value="CUSTOM" sx={{ textTransform: 'none', fontSize: 12, px: 1.5, gap: 0.75 }}>
                <ChecklistIcon sx={{ fontSize: 16 }} />
                Select Specific Cases
                <Chip
                  size="small"
                  label={selectedCaseIds.length}
                  color={scopeMode === 'CUSTOM' && selectedCaseIds.length > 0 ? 'primary' : 'default'}
                  sx={{ height: 18, fontSize: 10.5, fontWeight: 700 }}
                />
              </ToggleButton>
              <ToggleButton value="ALL" sx={{ textTransform: 'none', fontSize: 12, px: 1.5, gap: 0.75 }}>
                <SelectAllIcon sx={{ fontSize: 16 }} />
                All Project Cases
                {projectTotalCases > 0 && (
                  <Chip size="small" label={projectTotalCases} sx={{ height: 18, fontSize: 10.5 }} />
                )}
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>

          {form.project_id ? (
            scopeMode === 'CUSTOM' ? (
              <RunCasePicker
                projectId={form.project_id}
                isWaterfall={isWaterfall}
                sprints={hierarchy.sprints}
                milestones={hierarchy.milestones}
                modules={hierarchy.modules}
                selectedIds={selectedCaseIds}
                initialSprintFilter={form.sprint_id}
                initialMilestoneFilter={form.milestone_id}
                initialModuleFilter={form.project_module_id}
                onChange={setSelectedCaseIds}
                onTotalLoaded={handleTotalLoaded}
              />
            ) : (
              <Alert severity="info" sx={{ py: 0.5 }}>
                All active test cases in <strong>{selectedProject?.name || 'this project'}</strong>
                {projectTotalCases > 0 ? ` (${projectTotalCases} cases)` : ''} will be included in this run snapshot.
              </Alert>
            )
          ) : (
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
              Select a project first to browse its test cases.
            </Typography>
          )}
        </Box>

        <TextField
          label="Description"
          fullWidth
          size="small"
          multiline
          minRows={2}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />

        <ModalActions onCancel={handleClose} submitLabel="Create Run" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
