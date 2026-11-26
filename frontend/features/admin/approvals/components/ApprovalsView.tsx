'use client';

import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import Card from '@/components/ui/Card/Card';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import {
  useApprovalConfigs,
  useCancelApprovalBatch,
  useCreateApprovalConfig,
  useDecideWorkflowApproval,
  useDeleteApprovalConfig,
  useUpdateApprovalConfig,
  useWorkflowApprovals,
} from '../hooks/useApprovals';
import { useRoles } from '../../roles/hooks/useRoles';
import { useUsers } from '../../users/hooks/useUsers';
import { ENTITY_TYPE_OPTIONS, ENTITY_EVENT_OPTIONS } from '../types/approvals.types';
import type { ApprovalConfig, ApproverTargetType, WorkflowApprovalItem } from '../types/approvals.types';
import type { Role } from '../../roles/types/roles.types';
import type { TenantUser } from '../../users/types/users.types';

interface DraftStep {
  id: string;
  approverType: ApproverTargetType;
  roles: Role[];
  users: TenantUser[];
  ruleType: 'ANY' | 'ALL';
}

function makeStep(
  roles: Role[] = [],
  ruleType: 'ANY' | 'ALL' = 'ANY',
  approverType: ApproverTargetType = 'ROLE',
  users: TenantUser[] = [],
): DraftStep {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    approverType,
    roles,
    users,
    ruleType,
  };
}

const EMPTY_ROLES: Role[] = [];
const EMPTY_USERS: TenantUser[] = [];

// ─── Create / Edit Rule Modal ───────────────────────────────────────────────────
function RuleModal({
  open,
  editingRule,
  onClose,
}: {
  open: boolean;
  editingRule: ApprovalConfig | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const createMutation = useCreateApprovalConfig();
  const updateMutation = useUpdateApprovalConfig();
  const { data: rolesData } = useRoles({ enabled: open });
  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'active' },
    { enabled: open },
  );
  const roles = rolesData ?? EMPTY_ROLES;
  const users = usersData?.items ?? EMPTY_USERS;

  const [entityType, setEntityType] = useState('ISSUE');
  const [eventName, setEventName] = useState('');
  const [customEvent, setCustomEvent] = useState('');
  const [steps, setSteps] = useState<DraftStep[]>([makeStep()]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!editingRule) {
      setEntityType('ISSUE');
      setEventName('');
      setCustomEvent('');
      setSteps([makeStep()]);
      setError('');
      return;
    }

    const presets = ENTITY_EVENT_OPTIONS[editingRule.entity_type] ?? [];
    const normalizedEv = (editingRule.event_name || '').toLowerCase();
    setEntityType(editingRule.entity_type);
    if (presets.includes(normalizedEv)) {
      setEventName(normalizedEv);
      setCustomEvent('');
    } else {
      setEventName('__custom__');
      setCustomEvent(editingRule.event_name || '');
    }

    const roleById = new Map(roles.map((r) => [r.id, r]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const rawSteps = editingRule.approval_steps?.length
      ? editingRule.approval_steps
      : [
          {
            step_order: 1,
            approver_type: (editingRule.approver_user_ids?.length && !editingRule.approver_role_ids?.length
              ? 'USER'
              : 'ROLE') as ApproverTargetType,
            rule_type: (editingRule.require_all ? 'ALL' : 'ANY') as 'ALL' | 'ANY',
            approver_role_ids: editingRule.approver_role_ids ?? [],
            approver_roles: editingRule.approver_roles ?? [],
            approver_user_ids: editingRule.approver_user_ids ?? [],
            approver_users: editingRule.approver_users ?? [],
          },
        ];

    const mapped = rawSteps.map((st) => {
      const matchedRoles = (st.approver_role_ids || [])
        .map((rid) => {
          const fromList = roleById.get(rid);
          if (fromList) return fromList;
          const fallback = st.approver_roles?.find((ar) => ar.id === rid);
          return fallback
            ? ({ id: fallback.id, role_name: fallback.role_name } as Role)
            : null;
        })
        .filter((r): r is Role => Boolean(r));

      const matchedUsers = (st.approver_user_ids || [])
        .map((uid) => {
          const fromList = userById.get(uid);
          if (fromList) return fromList;
          const fallback = st.approver_users?.find((au) => au.id === uid);
          return fallback
            ? ({
                id: fallback.id,
                name: fallback.name,
                email: fallback.email,
                firstName: '',
                lastName: '',
                role: '',
                isActive: true,
                createdAt: '',
              } as TenantUser)
            : null;
        })
        .filter((u): u is TenantUser => Boolean(u));

      const inferredType: ApproverTargetType =
        st.approver_type === 'USER' || st.approver_type === 'ROLE'
          ? st.approver_type
          : matchedUsers.length > 0 && matchedRoles.length === 0
          ? 'USER'
          : 'ROLE';

      return makeStep(
        matchedRoles,
        st.rule_type === 'ALL' ? 'ALL' : 'ANY',
        inferredType,
        matchedUsers,
      );
    });

    setSteps(mapped.length > 0 ? mapped : [makeStep()]);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingRule]);

  const presetEvents = ENTITY_EVENT_OPTIONS[entityType] ?? [];
  const isBusy = createMutation.isPending || updateMutation.isPending;

  const handleClose = () => {
    setError('');
    createMutation.reset();
    updateMutation.reset();
    onClose();
  };

  const handleAddStep = () => {
    setSteps((prev) => [...prev, makeStep([], 'ANY', 'ROLE', [])]);
  };

  const handleRemoveStep = (idx: number) => {
    setSteps((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalEvent = (eventName === '__custom__' ? customEvent.trim() : eventName).toLowerCase();
    if (!finalEvent) {
      setError('Trigger event is required');
      return;
    }
    for (let i = 0; i < steps.length; i += 1) {
      const st = steps[i];
      if (st.approverType === 'USER' && st.users.length === 0) {
        setError(`Select at least one person for Step ${i + 1}`);
        return;
      }
      if (st.approverType === 'ROLE' && st.roles.length === 0) {
        setError(`Select at least one approver role for Step ${i + 1}`);
        return;
      }
    }

    const approval_steps = steps.map((st, idx) => ({
      step_order: idx + 1,
      approver_type: st.approverType,
      rule_type: st.ruleType,
      approver_role_ids: st.approverType === 'ROLE' ? st.roles.map((r) => r.id) : [],
      approver_user_ids: st.approverType === 'USER' ? st.users.map((u) => u.id) : [],
    }));
    const flatRoleIds = Array.from(
      new Set(approval_steps.flatMap((st) => st.approver_role_ids)),
    );
    const flatUserIds = Array.from(
      new Set(approval_steps.flatMap((st) => st.approver_user_ids)),
    );
    const anyAllMode = steps.some((st) => st.ruleType === 'ALL');
    const totalCount = flatRoleIds.length + flatUserIds.length;

    setError('');

    if (editingRule) {
      updateMutation.mutate(
        {
          id: editingRule.id,
          data: {
            entity_type: entityType,
            event_name: finalEvent,
            approver_role_ids: flatRoleIds,
            approver_user_ids: flatUserIds,
            approval_steps,
            require_all: anyAllMode,
            min_approvals: anyAllMode ? Math.max(1, totalCount) : 1,
          },
        },
        {
          onSuccess: () => {
            toast.success('Approval rule updated');
            handleClose();
          },
          onError: (err) => setError(getErrorMessage(err)),
        },
      );
      return;
    }

    createMutation.mutate(
      {
        entity_type: entityType,
        event_name: finalEvent,
        approver_role_ids: flatRoleIds,
        approver_user_ids: flatUserIds,
        approval_steps,
        require_all: anyAllMode,
        min_approvals: anyAllMode ? Math.max(1, totalCount) : 1,
        is_active: true,
      },
      {
        onSuccess: () => {
          toast.success('Approval rule created');
          handleClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingRule ? 'Edit Approval Rule' : 'Add Approval Rule'}
      subtitle="Assign each approval stage by Role or to Specific Person(s)"
      width={660}
    >
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.25, pt: 1 }}>
        {(error || createMutation.isError || updateMutation.isError) && (
          <Alert severity="error">
            {error || getErrorMessage(createMutation.error || updateMutation.error)}
          </Alert>
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Entity Type</InputLabel>
            <Select
              value={entityType}
              label="Entity Type"
              onChange={(e) => {
                const nextType = e.target.value;
                setEntityType(nextType);
                const nextPresets = ENTITY_EVENT_OPTIONS[nextType] ?? [];
                setEventName(nextPresets[0] ?? '');
                setCustomEvent('');
              }}
            >
              {ENTITY_TYPE_OPTIONS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Trigger Event *</InputLabel>
            <Select
              value={eventName}
              label="Trigger Event *"
              onChange={(e) => setEventName(e.target.value)}
            >
              {presetEvents.map((ev) => (
                <MenuItem key={ev} value={ev}>
                  {ev.replace(/_/g, ' ')}
                </MenuItem>
              ))}
              <MenuItem value="__custom__">— Custom event…</MenuItem>
            </Select>
          </FormControl>
        </Box>

        {eventName === '__custom__' && (
          <TextField
            label="Custom Event Name *"
            size="small"
            fullWidth
            value={customEvent}
            onChange={(e) => setCustomEvent(e.target.value)}
            placeholder="e.g. submit to qa or deploy_to_staging"
          />
        )}

        {entityType === 'TIMESHEET' && (
          <Alert severity="info" sx={{ py: 0.5 }}>
            Timesheet submissions authorize any approver role or specific person configured below to review submitted timesheets.
          </Alert>
        )}

        {/* Ordered Sequential Approval Steps */}
        <Box sx={{ display: 'grid', gap: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
              Sequential Approval Chain ({steps.length} step{steps.length > 1 ? 's' : ''})
            </Typography>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddStep}
              sx={{ textTransform: 'none', fontSize: 12 }}
            >
              Add Next Step
            </Button>
          </Box>

          {steps.map((step, idx) => {
            const targetCount =
              step.approverType === 'USER' ? step.users.length : step.roles.length;

            return (
              <Box key={step.id} sx={{ display: 'grid', gap: 0.75 }}>
                {idx > 0 && (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, py: 0.25 }}>
                    <ArrowDownwardIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                    <Typography sx={{ fontSize: 11, fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase' }}>
                      then
                    </Typography>
                  </Box>
                )}

                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'action.hover',
                    display: 'grid',
                    gap: 1.25,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                      <Chip
                        label={`Step ${idx + 1}`}
                        size="small"
                        color="primary"
                        sx={{ height: 22, fontSize: 11, fontWeight: 700 }}
                      />
                      <ToggleButtonGroup
                        size="small"
                        exclusive
                        value={step.approverType}
                        onChange={(_, val: ApproverTargetType | null) => {
                          if (!val) return;
                          setSteps((prev) =>
                            prev.map((s, sIdx) =>
                              sIdx === idx ? { ...s, approverType: val } : s,
                            ),
                          );
                        }}
                        aria-label={`Step ${idx + 1} assignment type`}
                      >
                        <ToggleButton
                          value="ROLE"
                          sx={{ textTransform: 'none', py: 0.25, px: 1.25, fontSize: 11.5, gap: 0.5 }}
                        >
                          <ShieldOutlinedIcon sx={{ fontSize: 14 }} />
                          By Role
                        </ToggleButton>
                        <ToggleButton
                          value="USER"
                          sx={{ textTransform: 'none', py: 0.25, px: 1.25, fontSize: 11.5, gap: 0.5 }}
                        >
                          <PersonOutlineIcon sx={{ fontSize: 14 }} />
                          Specific Person
                        </ToggleButton>
                      </ToggleButtonGroup>
                    </Box>

                    {steps.length > 1 && (
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Remove step ${idx + 1}`}
                        onClick={() => handleRemoveStep(idx)}
                      >
                        <DeleteOutlinedIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>

                  {step.approverType === 'ROLE' ? (
                    <Autocomplete<Role, true>
                      key={`role-${step.id}`}
                      multiple
                      size="small"
                      options={roles}
                      getOptionLabel={(r) => r?.role_name ?? ''}
                      isOptionEqualToValue={(opt, val) => opt.id === val.id}
                      value={step.roles}
                      onChange={(_, vals) =>
                        setSteps((prev) =>
                          prev.map((s, sIdx) => (sIdx === idx ? { ...s, roles: vals } : s)),
                        )
                      }
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label={`Step ${idx + 1} Approver Role(s) *`}
                          placeholder="Select role(s) for this step..."
                        />
                      )}
                    />
                  ) : (
                    <Autocomplete<TenantUser, true>
                      key={`user-${step.id}`}
                      multiple
                      size="small"
                      options={users}
                      getOptionLabel={(u) => (u?.email ? `${u?.name ?? ''} (${u.email})`.trim() : (u?.name ?? ''))}
                      isOptionEqualToValue={(opt, val) => opt.id === val.id}
                      value={step.users}
                      onChange={(_, vals) =>
                        setSteps((prev) =>
                          prev.map((s, sIdx) => (sIdx === idx ? { ...s, users: vals } : s)),
                        )
                      }
                      renderOption={(props, option) => (
                        <li {...props} key={option.id}>
                          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                              {option.name}
                            </Typography>
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              {option.email}
                              {option.role ? ` · ${option.role}` : ''}
                            </Typography>
                          </Box>
                        </li>
                      )}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label={`Step ${idx + 1} Specific Person(s) *`}
                          placeholder="Search by name or email..."
                        />
                      )}
                    />
                  )}

                  {targetCount > 1 && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Switch
                        size="small"
                        checked={step.ruleType === 'ALL'}
                        onChange={(e) =>
                          setSteps((prev) =>
                            prev.map((s, sIdx) =>
                              sIdx === idx
                                ? { ...s, ruleType: e.target.checked ? 'ALL' : 'ANY' }
                                : s,
                            ),
                          )
                        }
                        slotProps={{ input: { 'aria-label': `Step ${idx + 1} require all` } }}
                      />
                      <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                        {step.approverType === 'USER'
                          ? step.ruleType === 'ALL'
                            ? 'All selected people in this step must approve'
                            : 'Any selected person in this step can approve'
                          : step.ruleType === 'ALL'
                          ? 'All selected roles in this step must approve'
                          : 'Any selected role in this step can approve'}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            );
          })}
        </Box>

        <ModalActions
          onCancel={handleClose}
          submitLabel={editingRule ? 'Save Rule' : 'Create Rule'}
          loading={isBusy}
        />
      </Box>
    </Modal>
  );
}

// ─── Main View ──────────────────────────────────────────────────────────────────
export default function ApprovalsView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManageApprovals = canAny(PERMISSIONS.approvalsManage);
  const canViewConfigs = canAny(PERMISSIONS.approvalsView);

  const [tab, setTab] = useState<'rules' | 'requests'>('rules');
  const activeTab: 'rules' | 'requests' = canViewConfigs ? tab : 'requests';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<ApprovalConfig | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApprovalConfig | null>(null);
  const [filterEntity, setFilterEntity] = useState('');
  const [requestStatusFilter, setRequestStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [rejectTarget, setRejectTarget] = useState<WorkflowApprovalItem | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');

  const {
    data: configs = [],
    isLoading: loadingConfigs,
    isError: isConfigsError,
    refetch: refetchConfigs,
  } = useApprovalConfigs(filterEntity || undefined, canViewConfigs);
  const {
    data: inboxItems = [],
    isLoading: loadingInbox,
    isError: isInboxError,
    refetch: refetchInbox,
  } = useWorkflowApprovals(requestStatusFilter);
  const { data: pendingInboxItems = [] } = useWorkflowApprovals('PENDING');

  const updateMutation = useUpdateApprovalConfig();
  const deleteMutation = useDeleteApprovalConfig();
  const decideMutation = useDecideWorkflowApproval();
  const cancelBatchMutation = useCancelApprovalBatch();

  const pendingBatchCount = useMemo(
    () => new Set(pendingInboxItems.map((i) => i.approval_batch_id)).size,
    [pendingInboxItems],
  );

  const groupedRules = useMemo(
    () =>
      configs.reduce<Record<string, ApprovalConfig[]>>((acc, c) => {
        if (!acc[c.entity_type]) acc[c.entity_type] = [];
        acc[c.entity_type].push(c);
        return acc;
      }, {}),
    [configs],
  );

  const inboxBatches = useMemo(() => {
    const map = new Map<string, WorkflowApprovalItem[]>();
    for (const item of inboxItems) {
      const arr = map.get(item.approval_batch_id) ?? [];
      arr.push(item);
      map.set(item.approval_batch_id, arr);
    }
    return Array.from(map.entries()).map(([batchId, rows]) => ({
      batchId,
      rows: [...rows].sort((a, b) => a.step_order - b.step_order),
    }));
  }, [inboxItems]);

  const handleToggle = (config: ApprovalConfig) => {
    updateMutation.mutate(
      { id: config.id, data: { is_active: !config.is_active } },
      {
        onSuccess: () => toast.success(`Rule ${!config.is_active ? 'enabled' : 'disabled'}`),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(deleteTarget.id, {
      onSuccess: () => {
        setDeleteTarget(null);
        toast.success('Approval rule deleted');
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const handleApprove = (item: WorkflowApprovalItem) => {
    decideMutation.mutate(
      { approvalId: item.id, decision: 'APPROVED' },
      {
        onSuccess: (res) => {
          const data = res as Record<string, unknown> | undefined;
          toast.success(
            data?.all_steps_approved
              ? `Approved & transitioned ${item.issue_key || 'item'} cleanly`
              : `Step ${item.step_order} approved`,
          );
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    if (!rejectNotes.trim()) {
      toast.error('Please enter a reason for rejection');
      return;
    }
    decideMutation.mutate(
      {
        approvalId: rejectTarget.id,
        decision: 'REJECTED',
        decision_notes: rejectNotes.trim(),
      },
      {
        onSuccess: () => {
          setRejectTarget(null);
          setRejectNotes('');
          toast.success('Approval request rejected');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Approval Configuration"
        subtitle="Configure sequential multi-step approval chains and review pending workflow approval requests"
        action={
          canManageApprovals && activeTab === 'rules' ? (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingRule(null);
                setModalOpen(true);
              }}
              sx={{ py: 1, px: 2.5, fontSize: 14 }}
            >
              Add Rule
            </Button>
          ) : undefined
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
          <Tabs value={activeTab} onChange={(_, v) => setTab(v)}>
            {canViewConfigs && (
              <Tab value="rules" label="Approval Rules" sx={{ textTransform: 'none', fontWeight: 600 }} />
            )}
            <Tab
              value="requests"
              label={`Approval Requests (${pendingBatchCount})`}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            />
          </Tabs>
        </Box>

        {/* TAB 0: Approval Rules */}
        {activeTab === 'rules' && canViewConfigs && (
          <Box sx={{ display: 'grid', gap: 3 }}>
            {isConfigsError && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" size="small" onClick={() => refetchConfigs()}>
                    Retry
                  </Button>
                }
              >
                Could not load approval rules.
              </Alert>
            )}

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Chip
                label="All"
                onClick={() => setFilterEntity('')}
                color={!filterEntity ? 'primary' : 'default'}
                variant={!filterEntity ? 'filled' : 'outlined'}
              />
              {ENTITY_TYPE_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  label={o.label}
                  onClick={() => setFilterEntity(o.value === filterEntity ? '' : o.value)}
                  color={filterEntity === o.value ? 'primary' : 'default'}
                  variant={filterEntity === o.value ? 'filled' : 'outlined'}
                />
              ))}
            </Box>

            {loadingConfigs && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

            {!loadingConfigs && configs.length === 0 && (
              <Box sx={{ textAlign: 'center', py: 8 }}>
                <VerifiedOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                <Typography variant="h6" sx={{ color: 'text.secondary' }}>
                  No approval rules configured
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.disabled', mb: 2 }}>
                  Add sequential approval rules to require sign-off before status transitions
                </Typography>
                {canManageApprovals && (
                  <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={() => {
                      setEditingRule(null);
                      setModalOpen(true);
                    }}
                  >
                    Add First Rule
                  </Button>
                )}
              </Box>
            )}

            {Object.entries(groupedRules).map(([entityType, rules]) => (
              <Card key={entityType} sx={{ overflow: 'hidden' }}>
                <Box
                  sx={{
                    px: 2.5,
                    py: 1.5,
                    bgcolor: 'action.hover',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                  }}
                >
                  <VerifiedOutlinedIcon fontSize="small" color="primary" />
                  <Typography sx={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    {entityType.replace('_', ' ')}
                  </Typography>
                  <Chip
                    label={`${rules.length} rule${rules.length !== 1 ? 's' : ''}`}
                    size="small"
                    sx={{ height: 20, fontSize: 10 }}
                  />
                </Box>
                <Box>
                  {rules.map((config, idx) => {
                    const displaySteps = config.approval_steps?.length
                      ? config.approval_steps
                      : [
                          {
                            step_order: 1,
                            approver_type: (config.approver_user_ids?.length && !config.approver_role_ids?.length
                              ? 'USER'
                              : 'ROLE') as ApproverTargetType,
                            rule_type: (config.require_all ? 'ALL' : 'ANY') as 'ALL' | 'ANY',
                            approver_role_ids: config.approver_role_ids ?? [],
                            approver_roles: config.approver_roles ?? [],
                            approver_user_ids: config.approver_user_ids ?? [],
                            approver_users: config.approver_users ?? [],
                          },
                        ];

                    const hasAnyTarget = displaySteps.some(
                      (s) => s.approver_roles.length > 0 || (s.approver_users?.length ?? 0) > 0,
                    );

                    return (
                      <Box key={config.id}>
                        {idx > 0 && <Divider />}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2.5, py: 1.75, flexWrap: 'wrap' }}>
                          <Box sx={{ minWidth: 150 }}>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                              Trigger
                            </Typography>
                            <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>
                              {config.event_name.replace(/_/g, ' ')}
                            </Typography>
                          </Box>

                          <Box sx={{ flex: 1, minWidth: 220 }}>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5, mb: 0.5 }}>
                              Approval Flow
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                              {displaySteps.length > 0 && hasAnyTarget ? (
                                displaySteps.map((st, sIdx) => {
                                  const isUserStep =
                                    st.approver_type === 'USER' ||
                                    ((st.approver_users?.length ?? 0) > 0 && st.approver_roles.length === 0);
                                  const targetNames = isUserStep
                                    ? (st.approver_users ?? []).map((u) => u.name)
                                    : st.approver_roles.map((r) => r.role_name);
                                  const names = targetNames.join(', ');
                                  const quorumHint =
                                    targetNames.length > 1 ? ` (${st.rule_type})` : '';
                                  return (
                                    <Box key={st.step_order} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                                      {sIdx > 0 && (
                                        <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 700 }}>
                                          →
                                        </Typography>
                                      )}
                                      <Chip
                                        icon={
                                          isUserStep ? (
                                            <PersonOutlineIcon sx={{ fontSize: '14px !important' }} />
                                          ) : (
                                            <ShieldOutlinedIcon sx={{ fontSize: '14px !important' }} />
                                          )
                                        }
                                        label={
                                          displaySteps.length > 1
                                            ? `Step ${st.step_order}: ${names}${quorumHint}`
                                            : `${names}${quorumHint}`
                                        }
                                        size="small"
                                        variant="outlined"
                                        color={isUserStep ? 'secondary' : 'primary'}
                                        sx={{ height: 22, fontSize: 11, fontWeight: 600 }}
                                      />
                                    </Box>
                                  );
                                })
                              ) : (
                                <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>
                                  No approvers assigned
                                </Typography>
                              )}
                            </Box>
                          </Box>

                          <Box sx={{ minWidth: 110 }}>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                              Mode
                            </Typography>
                            <Typography sx={{ fontSize: 12.5 }}>
                              {displaySteps.length > 1
                                ? `${displaySteps.length}-step sequential`
                                : config.require_all
                                ? 'All required'
                                : 'Any approver'}
                            </Typography>
                          </Box>

                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            {canManageApprovals && (
                              <Switch
                                size="small"
                                checked={config.is_active}
                                onChange={() => handleToggle(config)}
                                disabled={updateMutation.isPending}
                                color="success"
                                slotProps={{ input: { 'aria-label': `Toggle ${config.entity_type} ${config.event_name}` } }}
                              />
                            )}
                            <Typography sx={{ fontSize: 12, color: config.is_active ? 'success.main' : 'text.disabled', minWidth: 48 }}>
                              {config.is_active ? 'Active' : 'Inactive'}
                            </Typography>
                            {canManageApprovals && (
                              <>
                                <Tooltip title="Edit rule">
                                  <IconButton
                                    size="small"
                                    aria-label={`Edit rule ${config.entity_type} ${config.event_name}`}
                                    onClick={() => {
                                      setEditingRule(config);
                                      setModalOpen(true);
                                    }}
                                  >
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Delete rule">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    aria-label={`Delete rule ${config.entity_type} ${config.event_name}`}
                                    onClick={() => setDeleteTarget(config)}
                                  >
                                    <DeleteOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                          </Box>
                        </Box>
                      </Box>
                    );
                  })}
                </Box>
              </Card>
            ))}
          </Box>
        )}

        {/* TAB 1: Approval Requests Inbox */}
        {activeTab === 'requests' && (
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            {isInboxError && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" size="small" onClick={() => refetchInbox()}>
                    Retry
                  </Button>
                }
              >
                Could not load approval requests.
              </Alert>
            )}

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
                <Chip
                  key={st}
                  label={st === 'ALL' ? 'All Requests' : st.charAt(0) + st.slice(1).toLowerCase()}
                  onClick={() => setRequestStatusFilter(st)}
                  color={requestStatusFilter === st ? 'primary' : 'default'}
                  variant={requestStatusFilter === st ? 'filled' : 'outlined'}
                />
              ))}
            </Box>

            {loadingInbox && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

            {!loadingInbox && inboxBatches.length === 0 && (
              <Box sx={{ textAlign: 'center', py: 8 }}>
                <VerifiedOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                <Typography variant="h6" sx={{ color: 'text.secondary' }}>
                  No {requestStatusFilter === 'ALL' ? '' : requestStatusFilter.toLowerCase()} approval requests
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.disabled' }}>
                  Approval requests submitted from bugs or issues will appear here.
                </Typography>
              </Box>
            )}

            <Box sx={{ display: 'grid', gap: 2 }}>
              {inboxBatches.map(({ batchId, rows }) => {
                const head = rows[0];
                const actionableRow = rows.find((r) => r.can_decide);
                const hasPending = rows.some((r) => r.approval_status === 'PENDING');
                const hasRejection = rows.some((r) => r.approval_status === 'REJECTED');
                const batchStatus = hasRejection
                  ? 'REJECTED'
                  : hasPending
                  ? 'PENDING'
                  : rows.every((r) => r.approval_status === 'CANCELLED')
                  ? 'CANCELLED'
                  : 'APPROVED';

                return (
                  <Card key={batchId} sx={{ p: 2.25, display: 'grid', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Chip
                            label={head.issue_key || head.issue_category || 'ITEM'}
                            size="small"
                            color="primary"
                            variant="outlined"
                            sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
                          />
                          <Typography sx={{ fontWeight: 600, fontSize: 15 }}>
                            {head.issue_title || 'Workflow Transition Request'}
                          </Typography>
                        </Box>
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.4 }}>
                          Transition: <strong>{head.transition_name || 'Transition'}</strong>{' '}
                          {head.from_state_name && head.to_state_name
                            ? `(${head.from_state_name} → ${head.to_state_name})`
                            : ''}{' '}
                          • Requested by <strong>{head.submitter_name || 'User'}</strong> •{' '}
                          {new Date(head.created_at).toLocaleString()}
                        </Typography>
                      </Box>

                      <Chip
                        label={batchStatus}
                        size="small"
                        color={
                          batchStatus === 'APPROVED'
                            ? 'success'
                            : batchStatus === 'REJECTED'
                            ? 'error'
                            : batchStatus === 'PENDING'
                            ? 'warning'
                            : 'default'
                        }
                        sx={{ fontWeight: 700, fontSize: 11 }}
                      />
                    </Box>

                    {/* Sequential Step Chain */}
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                      {rows.map((stepRow, sIdx) => {
                        const isApproved = stepRow.approval_status === 'APPROVED';
                        const isRejected = stepRow.approval_status === 'REJECTED';
                        const isWaitingPrev = stepRow.approval_status === 'PENDING' && !stepRow.is_current_step;
                        return (
                          <Box key={stepRow.id} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                            {sIdx > 0 && (
                              <Typography component="span" sx={{ color: 'text.secondary', fontSize: 12, fontWeight: 700 }}>
                                →
                              </Typography>
                            )}
                            <Box
                              sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 0.75,
                                px: 1.25,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: '1px solid',
                                borderColor: isApproved
                                  ? 'success.main'
                                  : isRejected
                                  ? 'error.main'
                                  : stepRow.is_current_step
                                  ? 'warning.main'
                                  : 'divider',
                                bgcolor: isApproved
                                  ? 'rgba(16, 185, 129, 0.08)'
                                  : isRejected
                                  ? 'rgba(239, 68, 68, 0.08)'
                                  : stepRow.is_current_step
                                  ? 'rgba(245, 158, 11, 0.08)'
                                  : 'action.hover',
                              }}
                            >
                              {isApproved ? (
                                <CheckCircleIcon sx={{ fontSize: 15, color: 'success.main' }} />
                              ) : isRejected ? (
                                <CloseIcon sx={{ fontSize: 15, color: 'error.main' }} />
                              ) : (
                                <HourglassEmptyIcon sx={{ fontSize: 14, color: stepRow.is_current_step ? 'warning.main' : 'text.disabled' }} />
                              )}
                              <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                                Step {stepRow.step_order}:{' '}
                                {stepRow.approver_user_name
                                  ? `Person · ${stepRow.approver_user_name}`
                                  : stepRow.approver_role_name
                                  ? `Role · ${stepRow.approver_role_name}`
                                  : 'Approver'}
                              </Typography>
                              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                                {isApproved
                                  ? `(Approved by ${stepRow.decided_by_name || 'Approver'})`
                                  : isRejected
                                  ? `(Rejected${stepRow.decision_notes ? `: ${stepRow.decision_notes}` : ''})`
                                  : stepRow.is_current_step
                                  ? '(Awaiting Decision)'
                                  : isWaitingPrev
                                  ? '(Waiting for prior step)'
                                  : `(${stepRow.approval_status})`}
                              </Typography>
                            </Box>
                          </Box>
                        );
                      })}
                    </Box>

                    {/* Decision Controls */}
                    {hasPending && (
                      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', flexWrap: 'wrap', pt: 0.5 }}>
                        {actionableRow ? (
                          <>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              disabled={decideMutation.isPending}
                              onClick={() => {
                                setRejectTarget(actionableRow);
                                setRejectNotes('');
                              }}
                              sx={{ textTransform: 'none' }}
                            >
                              Reject
                            </Button>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              disabled={decideMutation.isPending}
                              onClick={() => handleApprove(actionableRow)}
                              sx={{ textTransform: 'none' }}
                            >
                              Approve Step {actionableRow.step_order}
                            </Button>
                          </>
                        ) : (
                          canManageApprovals && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="inherit"
                              disabled={cancelBatchMutation.isPending}
                              onClick={() =>
                                cancelBatchMutation.mutate(batchId, {
                                  onSuccess: () => toast.success('Approval request cancelled'),
                                  onError: (err) => toast.error(getErrorMessage(err)),
                                })
                              }
                              sx={{ textTransform: 'none' }}
                            >
                              Cancel Request
                            </Button>
                          )
                        )}
                      </Box>
                    )}
                  </Card>
                );
              })}
            </Box>
          </Box>
        )}
      </Box>

      {canManageApprovals && (
        <RuleModal
          open={modalOpen}
          editingRule={editingRule}
          onClose={() => {
            setModalOpen(false);
            setEditingRule(null);
          }}
        />
      )}

      {/* Delete Rule Dialog */}
      <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>Delete Approval Rule?</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Are you sure you want to delete the approval rule for{' '}
            <strong>{deleteTarget?.entity_type}</strong> / <strong>{deleteTarget?.event_name}</strong>?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={deleteMutation.isPending}
            onClick={handleConfirmDelete}
            sx={{ textTransform: 'none' }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reject Reason Dialog */}
      <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          Reject Step {rejectTarget?.step_order} ({rejectTarget?.issue_key})
        </DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Rejection Reason *"
            size="small"
            fullWidth
            multiline
            minRows={2}
            placeholder="Explain why this request is rejected..."
            value={rejectNotes}
            onChange={(e) => setRejectNotes(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRejectTarget(null)} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={decideMutation.isPending || !rejectNotes.trim()}
            onClick={handleConfirmReject}
            sx={{ textTransform: 'none' }}
          >
            Reject
          </Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}
