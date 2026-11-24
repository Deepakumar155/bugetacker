'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Switch from '@mui/material/Switch';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import LinearProgress from '@mui/material/LinearProgress';
import Divider from '@mui/material/Divider';
import Autocomplete from '@mui/material/Autocomplete';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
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
import { useApprovalConfigs, useCreateApprovalConfig, useUpdateApprovalConfig, useDeleteApprovalConfig } from '../hooks/useApprovals';
import { useRoles } from '../../roles/hooks/useRoles';
import { ENTITY_TYPE_OPTIONS, ENTITY_EVENT_OPTIONS } from '../types/approvals.types';
import type { ApprovalConfig } from '../types/approvals.types';
import type { Role } from '../../roles/types/roles.types';

// ─── Create Modal ──────────────────────────────────────────────────────────────
function CreateApprovalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const mutation = useCreateApprovalConfig();
  const { data: roles = [] } = useRoles({ enabled: open });
  const [entityType, setEntityType] = useState('ISSUE');
  const [eventName, setEventName] = useState('');
  const [customEvent, setCustomEvent] = useState('');
  const [approverRoles, setApproverRoles] = useState<Role[]>([]);
  const [requireAll, setRequireAll] = useState(false);
  const [minApprovals, setMinApprovals] = useState(1);
  const [error, setError] = useState('');

  const presetEvents = ENTITY_EVENT_OPTIONS[entityType] ?? [];

  const handleClose = () => {
    setEntityType('ISSUE'); setEventName(''); setCustomEvent('');
    setApproverRoles([]); setRequireAll(false); setMinApprovals(1); setError('');
    mutation.reset(); onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalEvent = eventName === '__custom__' ? customEvent.trim() : eventName;
    if (!finalEvent) { setError('Event name is required'); return; }
    if (approverRoles.length === 0) { setError('Select at least one approver role'); return; }
    setError('');
    mutation.mutate(
      { entity_type: entityType, event_name: finalEvent, approver_role_ids: approverRoles.map((r) => r.id), require_all: requireAll, min_approvals: minApprovals, is_active: true },
      {
        onSuccess: () => { toast.success('Approval rule created'); handleClose(); },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title="Add Approval Rule" width={560}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Entity Type</InputLabel>
            <Select value={entityType} label="Entity Type" onChange={(e) => { setEntityType(e.target.value); setEventName(''); }}>
              {ENTITY_TYPE_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </Select>
          </FormControl>
          <FormControl size="small" fullWidth>
            <InputLabel>Trigger Event *</InputLabel>
            <Select value={eventName} label="Trigger Event *" onChange={(e) => setEventName(e.target.value)}>
              {presetEvents.map((ev) => <MenuItem key={ev} value={ev}>{ev.replace(/_/g, ' ')}</MenuItem>)}
              <MenuItem value="__custom__">— Custom event…</MenuItem>
            </Select>
          </FormControl>
        </Box>

        {eventName === '__custom__' && (
          <TextField label="Custom Event Name *" size="small" fullWidth value={customEvent} onChange={(e) => setCustomEvent(e.target.value)} placeholder="e.g. deploy_to_staging" />
        )}

        <Autocomplete<Role, true>
          multiple
          size="small"
          options={roles}
          getOptionLabel={(r) => r.role_name}
          value={approverRoles}
          onChange={(_, vals) => setApproverRoles(vals)}
          renderInput={(params) => <TextField {...params} label="Approver Roles *" placeholder="Choose roles that must approve..." />}
        />

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Switch size="small" checked={requireAll} onChange={(e) => setRequireAll(e.target.checked)} />
            <Typography sx={{ fontSize: 13 }}>{requireAll ? 'All approvers required' : 'Any approver sufficient'}</Typography>
          </Box>
          {!requireAll && (
            <TextField
              label="Min Approvals" size="small" type="number"
              slotProps={{ htmlInput: { min: 1, max: 10 } }}
              value={minApprovals}
              onChange={(e) => setMinApprovals(Math.max(1, Number(e.target.value)))}
            />
          )}
        </Box>

        <ModalActions onCancel={handleClose} submitLabel="Create Rule" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}

// ─── Main View ─────────────────────────────────────────────────────────────────
export default function ApprovalsView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManageApprovals = canAny(PERMISSIONS.approvalsManage);

  const [createOpen, setCreateOpen] = useState(false);
  const [filterEntity, setFilterEntity] = useState('');
  const { data: configs = [], isLoading, isError, refetch } = useApprovalConfigs(filterEntity || undefined);
  const updateMutation = useUpdateApprovalConfig();
  const deleteMutation = useDeleteApprovalConfig();

  const handleToggle = (config: ApprovalConfig) => {
    updateMutation.mutate(
      { id: config.id, data: { is_active: !config.is_active } },
      {
        onSuccess: () => toast.success(`Rule ${!config.is_active ? 'enabled' : 'disabled'}`),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleDelete = (config: ApprovalConfig) => {
    if (confirm(`Delete approval rule for ${config.entity_type} / ${config.event_name}?`)) {
      deleteMutation.mutate(config.id, {
        onSuccess: () => toast.success('Approval rule deleted'),
        onError: (err) => toast.error(getErrorMessage(err)),
      });
    }
  };

  // Group by entity_type
  const grouped = configs.reduce<Record<string, ApprovalConfig[]>>((acc, c) => {
    if (!acc[c.entity_type]) acc[c.entity_type] = [];
    acc[c.entity_type].push(c);
    return acc;
  }, {});

  return (
    <PageContainer>
      <PageHeader
        title="Approval Configuration"
        subtitle="Define which roles must approve status changes for issues, bugs, test cases, test runs, and projects"
        action={
          canManageApprovals ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
              Add Rule
            </Button>
          ) : undefined
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {isError && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Retry</Button>}>Could not load approval rules.</Alert>}

        {/* Filter by entity */}
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Chip label="All" onClick={() => setFilterEntity('')} color={!filterEntity ? 'primary' : 'default'} variant={!filterEntity ? 'filled' : 'outlined'} />
          {ENTITY_TYPE_OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} onClick={() => setFilterEntity(o.value === filterEntity ? '' : o.value)} color={filterEntity === o.value ? 'primary' : 'default'} variant={filterEntity === o.value ? 'filled' : 'outlined'} />
          ))}
        </Box>

        {isLoading && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

        {!isLoading && configs.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 8 }}>
            <VerifiedOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
            <Typography variant="h6" sx={{ color: 'text.secondary' }}>No approval rules configured</Typography>
            <Typography variant="body2" sx={{ color: 'text.disabled', mb: 2 }}>Add rules to require approval before status transitions</Typography>
            {canManageApprovals && (
              <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>Add First Rule</Button>
            )}
          </Box>
        )}

        {Object.entries(grouped).map(([entityType, rules]) => (
          <Card key={entityType} sx={{ overflow: 'hidden' }}>
            <Box sx={{ px: 2.5, py: 1.5, bgcolor: 'action.hover', borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1 }}>
              <VerifiedOutlinedIcon fontSize="small" color="primary" />
              <Typography sx={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 }}>{entityType.replace('_', ' ')}</Typography>
              <Chip label={`${rules.length} rule${rules.length !== 1 ? 's' : ''}`} size="small" sx={{ height: 20, fontSize: 10 }} />
            </Box>
            <Box>
              {rules.map((config, idx) => (
                <Box key={config.id}>
                  {idx > 0 && <Divider />}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2.5, py: 1.75, flexWrap: 'wrap' }}>
                    {/* Event */}
                    <Box sx={{ minWidth: 160 }}>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>Trigger</Typography>
                      <Typography sx={{ fontWeight: 600, fontSize: 13.5 }}>{config.event_name.replace(/_/g, ' ')}</Typography>
                    </Box>
                    {/* Approver roles */}
                    <Box sx={{ flex: 1 }}>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5, mb: 0.5 }}>Approver Roles</Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {config.approver_roles.length > 0
                          ? config.approver_roles.map((r) => <Chip key={r.id} label={r.role_name} size="small" variant="outlined" color="primary" sx={{ height: 22, fontSize: 11 }} />)
                          : <Typography sx={{ fontSize: 12, color: 'text.disabled' }}>No roles assigned</Typography>
                        }
                      </Box>
                    </Box>
                    {/* Policy */}
                    <Box sx={{ minWidth: 160 }}>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>Policy</Typography>
                      <Typography sx={{ fontSize: 12.5 }}>
                        {config.require_all ? 'All must approve' : `${config.min_approvals} of ${config.approver_roles.length} required`}
                      </Typography>
                    </Box>
                    {/* Toggle + delete */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {canManageApprovals && (
                        <Switch
                          size="small"
                          checked={config.is_active}
                          onChange={() => handleToggle(config)}
                          disabled={updateMutation.isPending}
                          color="success"
                        />
                      )}
                      <Typography sx={{ fontSize: 12, color: config.is_active ? 'success.main' : 'text.disabled' }}>{config.is_active ? 'Active' : 'Inactive'}</Typography>
                      {canManageApprovals && (
                        <IconButton size="small" color="error" onClick={() => handleDelete(config)} title="Delete rule">
                          <DeleteOutlinedIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                  </Box>
                </Box>
              ))}
            </Box>
          </Card>
        ))}
      </Box>

      {canManageApprovals && <CreateApprovalModal open={createOpen} onClose={() => setCreateOpen(false)} />}
    </PageContainer>
  );
}
