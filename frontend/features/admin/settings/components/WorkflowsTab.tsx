'use client';

import { useState, useMemo } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MuiButton from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import ListItemText from '@mui/material/ListItemText';
import OutlinedInput from '@mui/material/OutlinedInput';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import RestoreIcon from '@mui/icons-material/Restore';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useRoles } from '@/features/admin/roles/hooks/useRoles';
import {
  useWorkflowsList,
  useWorkflowDefaults,
  useWorkflowDetail,
  useCreateWorkflow,
  useCloneWorkflow,
  useSetDefaultWorkflow,
  useUpdateWorkflow,
  useDeleteWorkflow,
  useAddWorkflowState,
  useUpdateWorkflowState,
  useDeleteWorkflowState,
  useAddWorkflowTransition,
  useUpdateWorkflowTransition,
  useDeleteWorkflowTransition,
} from '../hooks/useSettingsData';
import type { Workflow, WorkflowState, WorkflowTransition } from '../types/settings.types';

type DeleteTarget =
  | { kind: 'workflow'; wf: Workflow }
  | { kind: 'state'; st: WorkflowState }
  | { kind: 'transition'; tr: WorkflowTransition };

const ENTITY_FILTERS = ['ALL', 'ISSUE', 'BUG', 'TEST_CASE', 'TEST_RUN'] as const;
const ENTITY_TYPES = ['ISSUE', 'BUG', 'TEST_CASE', 'TEST_RUN'] as const;
const ENTITY_LABELS: Record<string, string> = {
  BUG: 'Bug / Defect',
  ISSUE: 'Issue / Task',
  TEST_CASE: 'Test Case',
  TEST_RUN: 'Test Run',
};
const STATE_CATEGORIES = ['OPEN', 'IN_PROGRESS', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED'] as const;
const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export default function WorkflowsTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManageWorkflows = canAny(PERMISSIONS.workflowsManage);

  const [selectedEntity, setSelectedEntity] = useState<string>('ALL');
  const [selectedWfId, setSelectedWfId] = useState<string | null>(null);

  const [wfModalOpen, setWfModalOpen] = useState(false);
  const [editingWf, setEditingWf] = useState<Workflow | null>(null);
  const [cloningWf, setCloningWf] = useState<Workflow | null>(null);
  const [wfError, setWfError] = useState('');
  const [wfForm, setWfForm] = useState({
    name: '',
    entity_type: 'ISSUE',
    description: '',
    is_default: false,
  });

  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [editingState, setEditingState] = useState<WorkflowState | null>(null);
  const [stateError, setStateError] = useState('');
  const [stateForm, setStateForm] = useState({
    name: '',
    state_category: 'OPEN',
    color_hex: '#3B82F6',
    is_initial: false,
    is_terminal: false,
    sort_order: 1,
    rules: {
      allow_edit: true,
      allow_time_log: true,
      allow_test_run: true,
      allow_execution: true,
      allow_case_changes: true,
    },
  });

  const [transModalOpen, setTransModalOpen] = useState(false);
  const [editingTrans, setEditingTrans] = useState<WorkflowTransition | null>(null);
  const [transError, setTransError] = useState('');
  const [transForm, setTransForm] = useState({
    name: '',
    from_state_id: '',
    to_state_id: '',
    allowed_roles: [] as string[],
    requires_approval: false,
    requires_time_log: false,
  });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const { data: workspaceRoles = [] } = useRoles({ enabled: canManageWorkflows });

  const {
    data: allWfRows = [],
    isLoading: loadingWorkflows,
    isError: isWfError,
    error: wfLoadError,
  } = useWorkflowsList();

  const {
    data: defaultSummaries = [],
    isLoading: loadingDefaults,
  } = useWorkflowDefaults();

  const wfRows = useMemo(
    () =>
      selectedEntity === 'ALL'
        ? allWfRows
        : allWfRows.filter((w) => w.entity_type === selectedEntity),
    [allWfRows, selectedEntity],
  );

  const resolvedWfId =
    selectedWfId && wfRows.some((w) => w.id === selectedWfId)
      ? selectedWfId
      : (wfRows[0]?.id ?? null);

  const {
    data: workflowDetail,
    isLoading: loadingDetail,
    isError: isDetailError,
    error: detailLoadError,
  } = useWorkflowDetail(resolvedWfId);

  const selectedWorkflow = workflowDetail ?? wfRows.find((w) => w.id === resolvedWfId) ?? null;
  const isTenantWorkflow = Boolean(selectedWorkflow?.tenant_id);

  const stateRows = useMemo(
    () => [...(selectedWorkflow?.states ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [selectedWorkflow?.states],
  );
  const transitionRows = selectedWorkflow?.transitions ?? [];

  const stateNameById = useMemo(() => {
    const map = new Map<string, string>();
    stateRows.forEach((st) => map.set(st.id, st.name));
    return map;
  }, [stateRows]);

  const effectiveDefaultIdByEntity = useMemo(() => {
    const map = new Map<string, string>();
    defaultSummaries.forEach((d) => map.set(d.entity_type, d.workflow.id));
    return map;
  }, [defaultSummaries]);

  const systemDefaultByEntity = useMemo(() => {
    const map = new Map<string, Workflow>();
    allWfRows.forEach((w) => {
      if (!w.tenant_id && w.is_active) map.set(w.entity_type, w);
    });
    return map;
  }, [allWfRows]);

  const createWfMutation = useCreateWorkflow();
  const cloneWfMutation = useCloneWorkflow();
  const setDefaultWfMutation = useSetDefaultWorkflow();
  const updateWfMutation = useUpdateWorkflow();
  const deleteWfMutation = useDeleteWorkflow();
  const addStateMutation = useAddWorkflowState(resolvedWfId ?? '');
  const updateStateMutation = useUpdateWorkflowState();
  const deleteStateMutation = useDeleteWorkflowState();
  const addTransitionMutation = useAddWorkflowTransition(resolvedWfId ?? '');
  const updateTransitionMutation = useUpdateWorkflowTransition();
  const deleteTransitionMutation = useDeleteWorkflowTransition();

  const handleSetDefaultWf = (wf: Workflow) => {
    setDefaultWfMutation.mutate(wf.id, {
      onSuccess: () => {
        const entityLabel = ENTITY_LABELS[wf.entity_type] ?? wf.entity_type;
        toast.success(
          wf.tenant_id
            ? `Default ${entityLabel} workflow set to "${wf.name}"`
            : `Reverted ${entityLabel} to System Default ("${wf.name}")`,
        );
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const openCreateWfModal = () => {
    setEditingWf(null);
    setCloningWf(null);
    setWfError('');
    setWfForm({
      name: '',
      entity_type: selectedEntity !== 'ALL' ? selectedEntity : 'ISSUE',
      description: '',
      is_default: false,
    });
    setWfModalOpen(true);
  };

  const openEditWfModal = (wf: Workflow) => {
    setEditingWf(wf);
    setCloningWf(null);
    setWfError('');
    setWfForm({
      name: wf.name,
      entity_type: wf.entity_type,
      description: wf.description || '',
      is_default: wf.is_default,
    });
    setWfModalOpen(true);
  };

  const openCloneWfModal = (wf: Workflow) => {
    setEditingWf(null);
    setCloningWf(wf);
    setWfError('');
    setWfForm({
      name: `${wf.name} (Custom)`,
      entity_type: wf.entity_type,
      description: wf.description || '',
      is_default: true,
    });
    setWfModalOpen(true);
  };

  const closeWfModal = () => {
    setWfModalOpen(false);
    setEditingWf(null);
    setCloningWf(null);
    setWfError('');
  };

  const handleSaveWf = (e: React.FormEvent) => {
    e.preventDefault();
    const name = wfForm.name.trim();
    if (!name) {
      setWfError('Workflow name is required.');
      return;
    }
    setWfError('');

    if (cloningWf) {
      cloneWfMutation.mutate(
        {
          id: cloningWf.id,
          body: {
            name,
            description: wfForm.description.trim() || null,
            is_default: wfForm.is_default,
          },
        },
        {
          onSuccess: (created) => {
            toast.success(`Custom workflow "${name}" created for your workspace`);
            if (created?.id) setSelectedWfId(created.id);
            closeWfModal();
          },
          onError: (err) => setWfError(getErrorMessage(err)),
        },
      );
      return;
    }

    if (editingWf) {
      updateWfMutation.mutate(
        {
          id: editingWf.id,
          body: {
            name,
            description: wfForm.description.trim() || null,
            is_default: wfForm.is_default,
          },
        },
        {
          onSuccess: () => {
            toast.success(`Workflow "${name}" updated`);
            closeWfModal();
          },
          onError: (err) => setWfError(getErrorMessage(err)),
        },
      );
      return;
    }

    createWfMutation.mutate(
      {
        name,
        entity_type: wfForm.entity_type,
        description: wfForm.description.trim() || null,
        is_default: wfForm.is_default,
      },
      {
        onSuccess: (created) => {
          toast.success(`Workflow "${name}" created`);
          if (created?.id) setSelectedWfId(created.id);
          closeWfModal();
        },
        onError: (err) => setWfError(getErrorMessage(err)),
      },
    );
  };

  const handleToggleWfActive = (wf: Workflow) => {
    updateWfMutation.mutate(
      { id: wf.id, body: { is_active: !wf.is_active } },
      {
        onSuccess: () => {
          toast.success(`Workflow "${wf.name}" ${wf.is_active ? 'deactivated' : 'activated'}`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleDeleteWf = (wf: Workflow) => {
    if (deleteWfMutation.isPending) return;
    const prevSelected = resolvedWfId;
    if (prevSelected === wf.id) {
      const fallback = wfRows.find((w) => w.id !== wf.id)?.id ?? null;
      setSelectedWfId(fallback);
    }
    deleteWfMutation.mutate(wf.id, {
      onSuccess: () => {
        toast.success(`Workflow "${wf.name}" deleted`);
        setDeleteTarget(null);
      },
      onError: (err) => {
        if (prevSelected === wf.id) setSelectedWfId(prevSelected);
        toast.error(getErrorMessage(err));
      },
    });
  };

  const openAddStateModal = () => {
    setEditingState(null);
    setStateError('');
    setStateForm({
      name: '',
      state_category: 'OPEN',
      color_hex: '#3B82F6',
      is_initial: stateRows.length === 0,
      is_terminal: false,
      sort_order: stateRows.length + 1,
      rules: {
        allow_edit: true,
        allow_time_log: true,
        allow_test_run: true,
        allow_execution: true,
        allow_case_changes: true,
      },
    });
    setStateModalOpen(true);
  };

  const openEditStateModal = (st: WorkflowState) => {
    setEditingState(st);
    setStateError('');
    const defaultAllow = !(st.is_terminal || st.state_category === 'CLOSED');
    const stRules = st.rules ?? {};
    setStateForm({
      name: st.name,
      state_category: st.state_category,
      color_hex: st.color_hex || '#3B82F6',
      is_initial: st.is_initial,
      is_terminal: st.is_terminal,
      sort_order: st.sort_order ?? 1,
      rules: {
        allow_edit: stRules.allow_edit ?? defaultAllow,
        allow_time_log: stRules.allow_time_log ?? defaultAllow,
        allow_test_run: stRules.allow_test_run ?? defaultAllow,
        allow_execution: stRules.allow_execution ?? (defaultAllow && st.name.trim().toLowerCase() !== 'paused'),
        allow_case_changes: stRules.allow_case_changes ?? defaultAllow,
      },
    });
    setStateModalOpen(true);
  };

  const closeStateModal = () => {
    setStateModalOpen(false);
    setEditingState(null);
    setStateError('');
  };

  const handleSaveState = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedWfId) return;

    const name = stateForm.name.trim();
    if (!name) {
      setStateError('State name is required.');
      return;
    }

    const cleanHex = stateForm.color_hex.trim().toUpperCase();
    if (!HEX_PATTERN.test(cleanHex)) {
      setStateError('Color hex must be a 6-digit hex color like #3B82F6.');
      return;
    }

    const sortOrder = Number(stateForm.sort_order);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setStateError('Sort order must be a whole number >= 0.');
      return;
    }

    setStateError('');

    const wfEntity = selectedWorkflow?.entity_type;
    const rulesPayload: Record<string, boolean> = {
      allow_edit: stateForm.rules.allow_edit,
    };
    if (wfEntity === 'ISSUE' || wfEntity === 'BUG') {
      rulesPayload.allow_time_log = stateForm.rules.allow_time_log;
    } else if (wfEntity === 'TEST_CASE') {
      rulesPayload.allow_test_run = stateForm.rules.allow_test_run;
    } else if (wfEntity === 'TEST_RUN') {
      rulesPayload.allow_execution = stateForm.rules.allow_execution;
      rulesPayload.allow_case_changes = stateForm.rules.allow_case_changes;
    }

    const payload = {
      name,
      state_category: stateForm.state_category,
      color_hex: cleanHex,
      is_initial: stateForm.is_initial,
      is_terminal: stateForm.is_terminal,
      sort_order: sortOrder,
      rules: rulesPayload,
    };

    if (editingState) {
      updateStateMutation.mutate(
        { stateId: editingState.id, body: payload },
        {
          onSuccess: () => {
            toast.success(`State "${name}" updated`);
            closeStateModal();
          },
          onError: (err) => setStateError(getErrorMessage(err)),
        },
      );
      return;
    }

    addStateMutation.mutate(payload, {
      onSuccess: () => {
        toast.success(`State "${name}" added`);
        closeStateModal();
      },
      onError: (err) => setStateError(getErrorMessage(err)),
    });
  };

  const handleDeleteState = (st: WorkflowState) => {
    deleteStateMutation.mutate(st.id, {
      onSuccess: () => {
        toast.success(`State "${st.name}" deleted`);
        setDeleteTarget(null);
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const openAddTransModal = () => {
    setEditingTrans(null);
    setTransError('');
    setTransForm({
      name: '',
      from_state_id: stateRows[0]?.id ?? '',
      to_state_id: stateRows[1]?.id ?? '',
      allowed_roles: [],
      requires_approval: false,
      requires_time_log: false,
    });
    setTransModalOpen(true);
  };

  const openEditTransModal = (tr: WorkflowTransition) => {
    setEditingTrans(tr);
    setTransError('');
    setTransForm({
      name: tr.name,
      from_state_id: tr.from_state_id,
      to_state_id: tr.to_state_id,
      allowed_roles: [...(tr.allowed_roles ?? [])],
      requires_approval: tr.requires_approval,
      requires_time_log: Boolean(tr.requires_time_log),
    });
    setTransModalOpen(true);
  };

  const closeTransModal = () => {
    setTransModalOpen(false);
    setEditingTrans(null);
    setTransError('');
  };

  const handleSaveTransition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedWfId) return;

    const name = transForm.name.trim();
    if (!name) {
      setTransError('Transition name is required.');
      return;
    }
    if (!transForm.from_state_id || !transForm.to_state_id) {
      setTransError('Both source and target states are required.');
      return;
    }
    if (transForm.from_state_id === transForm.to_state_id) {
      setTransError('From State and To State must be different.');
      return;
    }

    setTransError('');
    const payload = {
      name,
      from_state_id: transForm.from_state_id,
      to_state_id: transForm.to_state_id,
      allowed_roles: transForm.allowed_roles,
      requires_approval:
        selectedWorkflow?.entity_type === 'TEST_CASE' ? false : transForm.requires_approval,
      requires_time_log:
        selectedWorkflow?.entity_type === 'ISSUE' || selectedWorkflow?.entity_type === 'BUG'
          ? transForm.requires_time_log
          : false,
    };

    if (editingTrans) {
      updateTransitionMutation.mutate(
        { transitionId: editingTrans.id, body: payload },
        {
          onSuccess: () => {
            toast.success(`Transition "${name}" updated`);
            closeTransModal();
          },
          onError: (err) => setTransError(getErrorMessage(err)),
        },
      );
      return;
    }

    addTransitionMutation.mutate(payload, {
      onSuccess: () => {
        toast.success(`Transition "${name}" added`);
        closeTransModal();
      },
      onError: (err) => setTransError(getErrorMessage(err)),
    });
  };

  const handleDeleteTransition = (trId: string, trName: string) => {
    deleteTransitionMutation.mutate(trId, {
      onSuccess: () => {
        toast.success(`Transition "${trName}" deleted`);
        setDeleteTarget(null);
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'workflow') {
      handleDeleteWf(deleteTarget.wf);
    } else if (deleteTarget.kind === 'state') {
      handleDeleteState(deleteTarget.st);
    } else {
      handleDeleteTransition(deleteTarget.tr.id, deleteTarget.tr.name);
    }
  };

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      {/* Active Default Workflows Switcher */}
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 16 }}>
            Active Default Workflows
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            New bugs, issues, test cases, and test runs automatically use these workflows. Switch or customize anytime without affecting existing items.
          </Typography>
        </Box>

        {loadingDefaults && defaultSummaries.length === 0 ? (
          <LinearProgress sx={{ borderRadius: 1, height: 3 }} />
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            {defaultSummaries.map((item) => {
              const globalWf = systemDefaultByEntity.get(item.entity_type);
              const eligibleOptions = allWfRows.filter(
                (w) =>
                  w.entity_type === item.entity_type &&
                  w.is_active &&
                  (!w.tenant_id || (w.states ?? []).some((s) => s.is_initial)),
              );
              const orderedStates = [...(item.workflow.states ?? [])].sort(
                (a, b) => a.sort_order - b.sort_order,
              );

              return (
                <Card
                  key={item.entity_type}
                  sx={{
                    p: 2,
                    display: 'grid',
                    gap: 1.25,
                    border: '1px solid',
                    borderColor: item.is_system_default ? 'divider' : 'primary.main',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
                      {ENTITY_LABELS[item.entity_type] ?? item.entity_type}
                    </Typography>
                    <Chip
                      label={item.is_system_default ? 'System Default' : 'Custom Default'}
                      size="small"
                      color={item.is_system_default ? 'default' : 'primary'}
                      variant={item.is_system_default ? 'outlined' : 'filled'}
                      sx={{ fontSize: 10, height: 20, fontWeight: 600 }}
                    />
                  </Box>

                  <Typography
                    onClick={() => {
                      if (selectedEntity !== 'ALL' && selectedEntity !== item.entity_type) {
                        setSelectedEntity('ALL');
                      }
                      setSelectedWfId(item.workflow.id);
                    }}
                    sx={{
                      fontSize: 14.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      '&:hover': { color: 'primary.main' },
                    }}
                  >
                    {item.workflow.name}
                  </Typography>

                  <Typography
                    sx={{
                      fontSize: 11.5,
                      color: 'text.secondary',
                      lineHeight: 1.4,
                      minHeight: 32,
                    }}
                  >
                    {orderedStates.length > 0
                      ? orderedStates.map((s) => s.name).join(' → ')
                      : 'No states configured'}
                  </Typography>

                  {canManageWorkflows && (
                    <Box sx={{ display: 'grid', gap: 1, pt: 0.5 }}>
                      <FormControl size="small" fullWidth>
                        <InputLabel>Default Workflow</InputLabel>
                        <Select
                          label="Default Workflow"
                          value={
                            eligibleOptions.some((w) => w.id === item.workflow.id)
                              ? item.workflow.id
                              : ''
                          }
                          disabled={setDefaultWfMutation.isPending}
                          onChange={(e) => {
                            const target = allWfRows.find((w) => w.id === e.target.value);
                            if (target && target.id !== item.workflow.id) {
                              handleSetDefaultWf(target);
                            }
                          }}
                        >
                          {eligibleOptions.map((opt) => (
                            <MenuItem key={opt.id} value={opt.id}>
                              {opt.tenant_id ? opt.name : `${opt.name} (System Default)`}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>

                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {item.is_system_default ? (
                          <MuiButton
                            size="small"
                            variant="outlined"
                            fullWidth
                            startIcon={<EditOutlinedIcon fontSize="small" />}
                            aria-label={`Customize default ${item.entity_type}`}
                            onClick={() => openCloneWfModal(item.workflow)}
                            sx={{ textTransform: 'none', fontSize: 12 }}
                          >
                            Customize
                          </MuiButton>
                        ) : globalWf ? (
                          <MuiButton
                            size="small"
                            variant="outlined"
                            color="warning"
                            fullWidth
                            startIcon={<RestoreIcon fontSize="small" />}
                            disabled={setDefaultWfMutation.isPending}
                            aria-label={`Revert ${item.entity_type} to System Default`}
                            onClick={() => handleSetDefaultWf(globalWf)}
                            sx={{ textTransform: 'none', fontSize: 12 }}
                          >
                            Use System Default
                          </MuiButton>
                        ) : null}
                      </Box>
                    </Box>
                  )}
                </Card>
              );
            })}
          </Box>
        )}
      </Box>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {ENTITY_FILTERS.map((entity) => (
          <Chip
            key={entity}
            label={entity}
            onClick={() => setSelectedEntity(entity)}
            color={selectedEntity === entity ? 'primary' : 'default'}
            variant={selectedEntity === entity ? 'filled' : 'outlined'}
            size="small"
            sx={{ fontWeight: selectedEntity === entity ? 600 : 400, cursor: 'pointer' }}
          />
        ))}
      </Box>

      {(isWfError || isDetailError) && (
        <Alert severity="error">
          Failed to load workflow data: {getErrorMessage(wfLoadError || detailLoadError)}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.08fr 1.12fr' }, gap: 3, alignItems: 'start' }}>
        {/* Workflows List */}
        <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 16 }}>Workflows</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Configurable lifecycle engines</Typography>
            </Box>
            {canManageWorkflows && (
              <Button startIcon={<AddIcon />} size="small" onClick={openCreateWfModal}>
                New Workflow
              </Button>
            )}
          </Box>

          <Card sx={{ position: 'relative', overflow: 'hidden' }}>
            {loadingWorkflows && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Workflow Name
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 105 }}>
                      Entity
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 145 }}>
                      Status
                    </TableCell>
                    {canManageWorkflows && (
                      <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                        Actions
                      </TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {wfRows.length === 0 && !loadingWorkflows ? (
                    <TableRow>
                      <TableCell colSpan={canManageWorkflows ? 4 : 3} sx={{ borderBottom: 0 }}>
                        <EmptyState title="No workflows" description="Add a workflow to define entity state machines" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    wfRows.map((wf) => {
                      const rowOwned = Boolean(wf.tenant_id);
                      const isEffectiveDefault = effectiveDefaultIdByEntity.get(wf.entity_type) === wf.id;
                      const hasInitialState = (wf.states ?? []).some((s) => s.is_initial);
                      return (
                        <TableRow
                          key={wf.id}
                          hover
                          selected={resolvedWfId === wf.id}
                          onClick={() => setSelectedWfId(wf.id)}
                          sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                        >
                          <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{wf.name}</TableCell>
                          <TableCell sx={{ py: 1.5 }}>
                            <Chip label={wf.entity_type} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                          </TableCell>
                          <TableCell sx={{ py: 1.5 }}>
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              <Chip
                                label={wf.is_active ? 'Active' : 'Draft'}
                                size="small"
                                color={wf.is_active ? 'success' : 'default'}
                                sx={{ fontSize: 10.5, height: 20 }}
                              />
                              {isEffectiveDefault && (
                                <Chip label="Active Default" size="small" color="primary" sx={{ fontSize: 10.5, height: 20, fontWeight: 600 }} />
                              )}
                              {!rowOwned && !isEffectiveDefault && (
                                <Chip label="Overridden" size="small" color="warning" variant="outlined" sx={{ fontSize: 10.5, height: 20 }} />
                              )}
                            </Box>
                          </TableCell>
                          {canManageWorkflows && (
                            <TableCell align="right" sx={{ py: 1.5, whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                              {rowOwned ? (
                                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                  {wf.is_active && !isEffectiveDefault && hasInitialState && (
                                    <MuiButton
                                      size="small"
                                      variant="outlined"
                                      disabled={setDefaultWfMutation.isPending}
                                      aria-label={`Set default ${wf.name}`}
                                      onClick={() => handleSetDefaultWf(wf)}
                                      sx={{ textTransform: 'none', fontSize: 11, py: 0.25, px: 0.9, whiteSpace: 'nowrap', flexShrink: 0 }}
                                    >
                                      Set Default
                                    </MuiButton>
                                  )}
                                  <IconButton
                                    size="small"
                                    aria-label={`Edit ${wf.name}`}
                                    onClick={() => openEditWfModal(wf)}
                                  >
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                  <Tooltip
                                    title={
                                      wf.is_active && isEffectiveDefault
                                        ? 'Switch the default workflow before deactivating this one'
                                        : wf.is_active
                                          ? 'Deactivate workflow'
                                          : 'Activate workflow'
                                    }
                                  >
                                    <span>
                                      <Switch
                                        size="small"
                                        checked={wf.is_active}
                                        disabled={updateWfMutation.isPending || (wf.is_active && isEffectiveDefault)}
                                        onChange={() => handleToggleWfActive(wf)}
                                        slotProps={{ input: { 'aria-label': `Activate ${wf.name}` } }}
                                      />
                                    </span>
                                  </Tooltip>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={`Delete ${wf.name}`}
                                    disabled={deleteWfMutation.isPending}
                                    onClick={() => setDeleteTarget({ kind: 'workflow', wf })}
                                  >
                                    <DeleteOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Box>
                              ) : (
                                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                                  {!isEffectiveDefault && wf.is_active && (
                                    <MuiButton
                                      size="small"
                                      variant="outlined"
                                      color="warning"
                                      startIcon={<RestoreIcon sx={{ fontSize: 14 }} />}
                                      disabled={setDefaultWfMutation.isPending}
                                      aria-label={`Use default ${wf.name}`}
                                      onClick={() => handleSetDefaultWf(wf)}
                                      sx={{ textTransform: 'none', fontSize: 11, py: 0.25, px: 0.9, whiteSpace: 'nowrap', flexShrink: 0 }}
                                    >
                                      Use Default
                                    </MuiButton>
                                  )}
                                  <MuiButton
                                    size="small"
                                    variant="outlined"
                                    startIcon={<EditOutlinedIcon fontSize="small" />}
                                    aria-label={`Customize ${wf.name}`}
                                    onClick={() => openCloneWfModal(wf)}
                                    sx={{ textTransform: 'none', fontSize: 11.5, py: 0.25, px: 1, whiteSpace: 'nowrap', flexShrink: 0 }}
                                  >
                                    Customize
                                  </MuiButton>
                                </Box>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>

        {/* States & Transitions of Selected Workflow */}
        <Box sx={{ display: 'grid', gap: 2.5, minWidth: 0 }}>
          {selectedWorkflow && !isTenantWorkflow && (
            <Alert
              severity="info"
              action={
                canManageWorkflows ? (
                  <MuiButton
                    color="inherit"
                    size="small"
                    onClick={() => openCloneWfModal(selectedWorkflow)}
                    sx={{ textTransform: 'none', whiteSpace: 'nowrap', fontWeight: 600 }}
                  >
                    Customize for Workspace
                  </MuiButton>
                ) : undefined
              }
            >
              Global system workflow (read-only). Create a custom tenant copy to add or edit states and transitions.
            </Alert>
          )}

          {/* States Card */}
          <Box sx={{ display: 'grid', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box>
                <Typography sx={{ fontWeight: 600, fontSize: 16 }}>
                  {selectedWorkflow ? `States: ${selectedWorkflow.name}` : 'Workflow States'}
                </Typography>
                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                  {selectedWorkflow
                    ? 'Configured lifecycle states, categories, and order'
                    : 'Select a workflow to view its states and transitions'}
                </Typography>
              </Box>
              {selectedWorkflow && canManageWorkflows && isTenantWorkflow && (
                <Button startIcon={<AddIcon />} size="small" onClick={openAddStateModal}>
                  Add State
                </Button>
              )}
            </Box>

            <Card sx={{ position: 'relative', overflow: 'hidden' }}>
              {loadingDetail && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                        State Name
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                        Category
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 115 }}>
                        Color
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 105 }}>
                        Type
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 65 }}>
                        Order
                      </TableCell>
                      {canManageWorkflows && isTenantWorkflow && (
                        <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 90 }}>
                          Actions
                        </TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {!selectedWorkflow ? (
                      <TableRow>
                        <TableCell colSpan={canManageWorkflows && isTenantWorkflow ? 6 : 5} sx={{ borderBottom: 0, py: 4, textAlign: 'center', color: 'text.secondary' }}>
                          Select a workflow to view and manage its states
                        </TableCell>
                      </TableRow>
                    ) : stateRows.length === 0 && !loadingDetail ? (
                      <TableRow>
                        <TableCell colSpan={canManageWorkflows && isTenantWorkflow ? 6 : 5} sx={{ borderBottom: 0 }}>
                          <EmptyState title="No states configured" description="Add states to define the workflow lifecycle" />
                        </TableCell>
                      </TableRow>
                    ) : (
                      stateRows.map((st) => (
                        <TableRow key={st.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{st.name}</TableCell>
                          <TableCell sx={{ py: 1.5, fontSize: 12.5, color: 'text.secondary' }}>{st.state_category}</TableCell>
                          <TableCell sx={{ py: 1.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: st.color_hex || '#6b7280', border: '1px solid', borderColor: 'divider' }} />
                              <Typography sx={{ fontSize: 12, fontFamily: 'monospace', color: 'text.secondary' }}>
                                {st.color_hex || '—'}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell sx={{ py: 1.5 }}>
                            {st.is_initial ? (
                              <Chip label="Initial" size="small" color="info" sx={{ fontSize: 10, height: 20 }} />
                            ) : st.is_terminal ? (
                              <Chip label="Terminal" size="small" color="success" sx={{ fontSize: 10, height: 20 }} />
                            ) : (
                              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Intermediate</Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{st.sort_order}</TableCell>
                          {canManageWorkflows && isTenantWorkflow && (
                            <TableCell align="right" sx={{ py: 1.5 }}>
                              <IconButton
                                size="small"
                                aria-label={`Edit state ${st.name}`}
                                onClick={() => openEditStateModal(st)}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                aria-label={`Delete state ${st.name}`}
                                disabled={deleteStateMutation.isPending}
                                onClick={() => setDeleteTarget({ kind: 'state', st })}
                              >
                                <DeleteOutlinedIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Box>

          {/* Transitions Card */}
          {selectedWorkflow && (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography sx={{ fontWeight: 600, fontSize: 16 }}>Transitions</Typography>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    Allowed state transitions for this workflow
                  </Typography>
                </Box>
                {canManageWorkflows && isTenantWorkflow && stateRows.length >= 2 && (
                  <Button startIcon={<AddIcon />} size="small" onClick={openAddTransModal}>
                    Add Transition
                  </Button>
                )}
              </Box>

              <Card sx={{ position: 'relative', overflow: 'hidden' }}>
                {loadingDetail && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                          Transition
                        </TableCell>
                        <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                          Flow
                        </TableCell>
                        <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                          Approval
                        </TableCell>
                        <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                          Allowed Roles
                        </TableCell>
                        {canManageWorkflows && isTenantWorkflow && (
                          <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 90 }}>
                            Actions
                          </TableCell>
                        )}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {transitionRows.length === 0 && !loadingDetail ? (
                        <TableRow>
                          <TableCell colSpan={canManageWorkflows && isTenantWorkflow ? 5 : 4} sx={{ borderBottom: 0 }}>
                            <EmptyState
                              title="No transitions configured"
                              description={
                                isTenantWorkflow && stateRows.length < 2
                                  ? 'Add at least two states before creating transitions'
                                  : 'Define valid paths between workflow states'
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ) : (
                        transitionRows.map((tr) => {
                          const fromLabel = stateNameById.get(tr.from_state_id) || tr.from_state_id;
                          const toLabel = stateNameById.get(tr.to_state_id) || tr.to_state_id;
                          const allowedRoles = tr.allowed_roles ?? [];
                          return (
                            <TableRow key={tr.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                              <TableCell sx={{ py: 1.5, fontSize: 13.5, fontWeight: 500 }}>{tr.name}</TableCell>
                              <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                                {fromLabel} → {toLabel}
                              </TableCell>
                              <TableCell sx={{ py: 1.5 }}>
                                <Chip
                                  label={tr.requires_approval ? 'Required' : 'None'}
                                  size="small"
                                  color={tr.requires_approval ? 'warning' : 'default'}
                                  variant="outlined"
                                  sx={{ fontSize: 10.5, height: 20 }}
                                />
                              </TableCell>
                              <TableCell sx={{ py: 1.5 }}>
                                {allowedRoles.length > 0 ? (
                                  <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                    {allowedRoles.map((r) => (
                                      <Chip
                                        key={r}
                                        label={r}
                                        size="small"
                                        variant="outlined"
                                        sx={{ fontSize: 10.5, height: 20 }}
                                      />
                                    ))}
                                  </Box>
                                ) : (
                                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                    Any role
                                  </Typography>
                                )}
                              </TableCell>
                              {canManageWorkflows && isTenantWorkflow && (
                                <TableCell align="right" sx={{ py: 1.5, whiteSpace: 'nowrap' }}>
                                  <IconButton
                                    size="small"
                                    aria-label={`Edit transition ${tr.name}`}
                                    onClick={() => openEditTransModal(tr)}
                                  >
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={`Delete transition ${tr.name}`}
                                    disabled={deleteTransitionMutation.isPending}
                                    onClick={() => setDeleteTarget({ kind: 'transition', tr })}
                                  >
                                    <DeleteOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Card>
            </Box>
          )}
        </Box>
      </Box>

      {/* Modal: Create / Edit / Clone Workflow */}
      {canManageWorkflows && (
        <Modal
          open={wfModalOpen}
          onClose={closeWfModal}
          title={
            cloningWf
              ? 'Customize Workflow for Workspace'
              : editingWf
                ? 'Edit Workflow'
                : 'Create New Workflow'
          }
          width={480}
        >
          <Box component="form" noValidate onSubmit={handleSaveWf} sx={{ display: 'grid', gap: 2.5 }}>
            {wfError && <Alert severity="error">{wfError}</Alert>}

            {cloningWf && (
              <Alert severity="info">
                Saving creates an editable copy of this workflow (with all its states & transitions) strictly for your workspace.
              </Alert>
            )}

            <TextField
              label="Workflow Name *"
              size="small"
              fullWidth
              placeholder="e.g. Standard Bug Lifecycle"
              value={wfForm.name}
              onChange={(e) => setWfForm((f) => ({ ...f, name: e.target.value }))}
            />

            <FormControl size="small" fullWidth disabled={Boolean(editingWf || cloningWf)}>
              <InputLabel>Entity Type</InputLabel>
              <Select
                label="Entity Type"
                value={wfForm.entity_type}
                onChange={(e) => setWfForm((f) => ({ ...f, entity_type: e.target.value }))}
              >
                {ENTITY_TYPES.map((t) => (
                  <MenuItem key={t} value={t}>
                    {t}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Description (optional)"
              size="small"
              fullWidth
              multiline
              minRows={2}
              value={wfForm.description}
              onChange={(e) => setWfForm((f) => ({ ...f, description: e.target.value }))}
            />

            {!editingWf && !cloningWf ? (
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                New workflows start in Draft mode. Add an initial state, activate it, then click Set Default.
              </Typography>
            ) : (
              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      disabled={Boolean(editingWf && !editingWf.is_active)}
                      checked={wfForm.is_default}
                      onChange={(e) => setWfForm((f) => ({ ...f, is_default: e.target.checked }))}
                    />
                  }
                  label="Set as default workflow for this entity type"
                />
                {editingWf && !editingWf.is_active && (
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                    Activate this workflow before setting it as default.
                  </Typography>
                )}
              </Box>
            )}

            <ModalActions
              onCancel={closeWfModal}
              submitLabel={
                cloningWf
                  ? 'Create Custom Copy'
                  : editingWf
                    ? 'Save Changes'
                    : 'Create Workflow'
              }
              loading={createWfMutation.isPending || cloneWfMutation.isPending || updateWfMutation.isPending}
            />
          </Box>
        </Modal>
      )}

      {/* Modal: Add / Edit State */}
      {canManageWorkflows && (
        <Modal
          open={stateModalOpen}
          onClose={closeStateModal}
          title={editingState ? 'Edit Workflow State' : 'Add Workflow State'}
          width={480}
        >
          <Box component="form" noValidate onSubmit={handleSaveState} sx={{ display: 'grid', gap: 2.5 }}>
            {stateError && <Alert severity="error">{stateError}</Alert>}

            <TextField
              label="State Name *"
              size="small"
              fullWidth
              placeholder="e.g. In Review"
              value={stateForm.name}
              onChange={(e) => setStateForm((f) => ({ ...f, name: e.target.value }))}
            />

            <FormControl size="small" fullWidth>
              <InputLabel>State Category</InputLabel>
              <Select
                label="State Category"
                value={stateForm.state_category}
                onChange={(e) => setStateForm((f) => ({ ...f, state_category: e.target.value }))}
              >
                {STATE_CATEGORIES.map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, alignItems: 'center' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <input
                  type="color"
                  aria-label="Pick state color"
                  value={HEX_PATTERN.test(stateForm.color_hex) ? stateForm.color_hex : '#3B82F6'}
                  onChange={(e) => setStateForm((f) => ({ ...f, color_hex: e.target.value.toUpperCase() }))}
                  style={{ width: 38, height: 38, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <TextField
                  label="Color Hex"
                  size="small"
                  fullWidth
                  value={stateForm.color_hex}
                  onChange={(e) => setStateForm((f) => ({ ...f, color_hex: e.target.value }))}
                />
              </Box>
              <TextField
                label="Sort Order"
                size="small"
                type="number"
                fullWidth
                slotProps={{ htmlInput: { min: 0 } }}
                value={stateForm.sort_order}
                onChange={(e) => setStateForm((f) => ({ ...f, sort_order: Number(e.target.value) }))}
              />
            </Box>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={stateForm.is_initial}
                    onChange={(e) => setStateForm((f) => ({ ...f, is_initial: e.target.checked }))}
                  />
                }
                label="Initial State"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={stateForm.is_terminal}
                    onChange={(e) =>
                      setStateForm((f) => ({
                        ...f,
                        is_terminal: e.target.checked,
                        rules: e.target.checked
                          ? {
                              allow_edit: false,
                              allow_time_log: false,
                              allow_test_run: false,
                              allow_execution: false,
                              allow_case_changes: false,
                            }
                          : f.rules,
                      }))
                    }
                  />
                }
                label="Terminal State"
              />
            </Box>

            <Box
              sx={{
                p: 1.75,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'action.hover',
                display: 'grid',
                gap: 0.75,
              }}
            >
              <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary' }}>
                State Behavior Rules
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={stateForm.rules.allow_edit}
                    onChange={(e) =>
                      setStateForm((f) => ({ ...f, rules: { ...f.rules, allow_edit: e.target.checked } }))
                    }
                  />
                }
                label="Allow Editing in this state"
              />
              {(selectedWorkflow?.entity_type === 'ISSUE' || selectedWorkflow?.entity_type === 'BUG') && (
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={stateForm.rules.allow_time_log}
                      onChange={(e) =>
                        setStateForm((f) => ({ ...f, rules: { ...f.rules, allow_time_log: e.target.checked } }))
                      }
                    />
                  }
                  label="Allow Time Logging in this state"
                />
              )}
              {selectedWorkflow?.entity_type === 'TEST_CASE' && (
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={stateForm.rules.allow_test_run}
                      onChange={(e) =>
                        setStateForm((f) => ({ ...f, rules: { ...f.rules, allow_test_run: e.target.checked } }))
                      }
                    />
                  }
                  label="Allow in Test Runs (can be added & executed)"
                />
              )}
              {selectedWorkflow?.entity_type === 'TEST_RUN' && (
                <>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={stateForm.rules.allow_execution}
                        onChange={(e) =>
                          setStateForm((f) => ({ ...f, rules: { ...f.rules, allow_execution: e.target.checked } }))
                        }
                      />
                    }
                    label="Allow Test Execution (record Pass/Fail)"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={stateForm.rules.allow_case_changes}
                        onChange={(e) =>
                          setStateForm((f) => ({ ...f, rules: { ...f.rules, allow_case_changes: e.target.checked } }))
                        }
                      />
                    }
                    label="Allow Adding/Removing Test Cases"
                  />
                </>
              )}
            </Box>

            <ModalActions
              onCancel={closeStateModal}
              submitLabel={editingState ? 'Save State' : 'Add State'}
              loading={addStateMutation.isPending || updateStateMutation.isPending}
            />
          </Box>
        </Modal>
      )}

      {/* Modal: Add / Edit Transition */}
      {canManageWorkflows && (
        <Modal
          open={transModalOpen}
          onClose={closeTransModal}
          title={editingTrans ? 'Edit Workflow Transition' : 'Add Workflow Transition'}
          width={460}
        >
          <Box component="form" noValidate onSubmit={handleSaveTransition} sx={{ display: 'grid', gap: 2.5 }}>
            {transError && <Alert severity="error">{transError}</Alert>}

            <TextField
              label="Transition Name *"
              size="small"
              fullWidth
              placeholder="e.g. Submit for Review"
              value={transForm.name}
              onChange={(e) => setTransForm((f) => ({ ...f, name: e.target.value }))}
            />

            <FormControl size="small" fullWidth>
              <InputLabel>From State</InputLabel>
              <Select
                label="From State"
                value={transForm.from_state_id}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setTransForm((f) => ({
                    ...f,
                    from_state_id: nextFrom,
                    to_state_id:
                      f.to_state_id === nextFrom
                        ? (stateRows.find((s) => s.id !== nextFrom)?.id ?? '')
                        : f.to_state_id,
                  }));
                }}
              >
                {stateRows.map((st) => (
                  <MenuItem key={st.id} value={st.id}>
                    {st.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel>To State</InputLabel>
              <Select
                label="To State"
                value={transForm.to_state_id}
                onChange={(e) => setTransForm((f) => ({ ...f, to_state_id: e.target.value }))}
              >
                {stateRows
                  .filter((st) => st.id !== transForm.from_state_id)
                  .map((st) => (
                    <MenuItem key={st.id} value={st.id}>
                      {st.name}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>

            <Box>
              <FormControl size="small" fullWidth>
                <InputLabel>Allowed Roles (optional)</InputLabel>
                <Select
                  multiple
                  value={transForm.allowed_roles}
                  input={<OutlinedInput label="Allowed Roles (optional)" />}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTransForm((f) => ({
                      ...f,
                      allowed_roles: typeof val === 'string' ? val.split(',') : val,
                    }));
                  }}
                  renderValue={(selected) =>
                    selected.length === 0 ? (
                      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Any role</Typography>
                    ) : (
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {selected.map((val) => (
                          <Chip key={val} label={val} size="small" sx={{ height: 20, fontSize: 11 }} />
                        ))}
                      </Box>
                    )
                  }
                >
                  {Array.from(
                    new Set([
                      ...workspaceRoles.filter((r) => r.is_active).map((r) => r.role_name),
                      ...transForm.allowed_roles,
                    ]),
                  ).map((roleName) => (
                    <MenuItem key={roleName} value={roleName}>
                      <Checkbox size="small" checked={transForm.allowed_roles.includes(roleName)} />
                      <ListItemText primary={roleName} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.5 }}>
                Leave empty to allow any role with permission. Admins can always transition.
              </Typography>
            </Box>

            <Box>
              <FormControlLabel
                control={
                  <Switch
                    disabled={selectedWorkflow?.entity_type === 'TEST_CASE'}
                    checked={
                      selectedWorkflow?.entity_type === 'TEST_CASE'
                        ? false
                        : transForm.requires_approval
                    }
                    onChange={(e) => setTransForm((f) => ({ ...f, requires_approval: e.target.checked }))}
                  />
                }
                label="Requires Approval"
              />
              {selectedWorkflow?.entity_type === 'TEST_CASE' && (
                <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: -0.25 }}>
                  Approval queues are supported for Issue, Bug, and Test Run workflows.
                </Typography>
              )}
            </Box>

            {(selectedWorkflow?.entity_type === 'ISSUE' || selectedWorkflow?.entity_type === 'BUG') && (
              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={transForm.requires_time_log}
                      onChange={(e) => setTransForm((f) => ({ ...f, requires_time_log: e.target.checked }))}
                    />
                  }
                  label="Prompt for Work Hours on Transition"
                />
                <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: -0.25 }}>
                  Opens a popup asking the user to enter hours worked when executing this transition.
                </Typography>
              </Box>
            )}

            <ModalActions
              onCancel={closeTransModal}
              submitLabel={editingTrans ? 'Save Transition' : 'Add Transition'}
              loading={addTransitionMutation.isPending || updateTransitionMutation.isPending}
            />
          </Box>
        </Modal>
      )}

      {/* Modal: Confirm Destructive Delete */}
      {canManageWorkflows && deleteTarget && (
        <Modal
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title={
            deleteTarget.kind === 'workflow'
              ? 'Delete Workflow'
              : deleteTarget.kind === 'state'
                ? 'Delete Workflow State'
                : 'Delete Transition'
          }
          width={420}
        >
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            <Typography sx={{ fontSize: 14, color: 'text.secondary', lineHeight: 1.5 }}>
              {deleteTarget.kind === 'workflow'
                ? `Delete workflow "${deleteTarget.wf.name}" and all of its states and transitions? This cannot be undone.`
                : deleteTarget.kind === 'state'
                  ? `Delete state "${deleteTarget.st.name}"? Transitions connected to this state will also be affected.`
                  : `Delete transition "${deleteTarget.tr.name}"? Users will no longer see this transition path.`}
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25 }}>
              <MuiButton
                variant="outlined"
                onClick={() => setDeleteTarget(null)}
                disabled={
                  deleteWfMutation.isPending ||
                  deleteStateMutation.isPending ||
                  deleteTransitionMutation.isPending
                }
                sx={{ textTransform: 'none' }}
              >
                Cancel
              </MuiButton>
              <MuiButton
                variant="contained"
                color="error"
                onClick={handleConfirmDelete}
                disabled={
                  deleteWfMutation.isPending ||
                  deleteStateMutation.isPending ||
                  deleteTransitionMutation.isPending
                }
                sx={{ textTransform: 'none' }}
              >
                Delete
              </MuiButton>
            </Box>
          </Box>
        </Modal>
      )}
    </Box>
  );
}
