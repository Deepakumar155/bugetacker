'use client';

import { useState, useMemo } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import Switch from '@mui/material/Switch';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import AddIcon from '@mui/icons-material/Add';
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
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import {
  useNotificationRulesList,
  useCreateNotificationRule,
  useUpdateNotificationRule,
  useDeleteNotificationRule,
} from '../hooks/useSettingsData';
import type { NotificationRule } from '../types/settings.types';

const EVENT_TYPES = [
  'ISSUE_CREATED',
  'ISSUE_ASSIGNED',
  'ISSUE_STATUS_CHANGED',
  'COMMENT_ADDED',
  'TEST_EXECUTION_FAILED',
  'APPROVAL_REQUESTED',
  'APPROVAL_DECIDED',
] as const;

const CHANNELS = ['EMAIL', 'IN_APP'] as const;

export default function NotificationRulesTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.notificationRulesManage);
  const canViewNotificationRules = canAny(PERMISSIONS.notificationRulesView);
  const canViewRoles = canAny(PERMISSIONS.rolesView) || canViewNotificationRules;
  const canViewProjects = canAny(PERMISSIONS.projectsView) || canViewNotificationRules;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<NotificationRule | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    event_type: 'ISSUE_CREATED',
    target_channel: 'EMAIL',
    project_id: '',
    target_role_id: '',
    is_active: true,
  });

  const { data: rows = [], isLoading, isError, error } = useNotificationRulesList();
  const { data: roles = [] } = useRoles({ enabled: canViewRoles });
  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: canViewProjects },
  );
  const projects = projectsData?.items ?? [];

  const roleNameById = useMemo(() => {
    const map = new Map<string, string>();
    roles.forEach((r) => map.set(r.id, r.role_name));
    return map;
  }, [roles]);

  const projectNameById = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [projects]);

  const createMutation = useCreateNotificationRule();
  const updateMutation = useUpdateNotificationRule();
  const deleteMutation = useDeleteNotificationRule();

  const openAddModal = () => {
    setEditingRule(null);
    setFormError('');
    setForm({
      event_type: 'ISSUE_CREATED',
      target_channel: 'EMAIL',
      project_id: '',
      target_role_id: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (rule: NotificationRule) => {
    setEditingRule(rule);
    setFormError('');
    setForm({
      event_type: rule.event_type,
      target_channel: rule.target_channel,
      project_id: rule.project_id || '',
      target_role_id: rule.target_role_id || '',
      is_active: rule.is_active,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingRule(null);
    setFormError('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const payload = {
      event_type: form.event_type,
      target_channel: form.target_channel,
      project_id: form.project_id || null,
      target_role_id: form.target_role_id || null,
      is_active: form.is_active,
    };

    if (editingRule) {
      updateMutation.mutate(
        { id: editingRule.id, body: payload },
        {
          onSuccess: () => {
            toast.success('Notification rule updated');
            closeModal();
          },
          onError: (err) => setFormError(getErrorMessage(err)),
        },
      );
      return;
    }

    createMutation.mutate(payload, {
      onSuccess: () => {
        toast.success('Notification rule configured');
        closeModal();
      },
      onError: (err) => setFormError(getErrorMessage(err)),
    });
  };

  const handleToggleActive = (rule: NotificationRule) => {
    updateMutation.mutate(
      { id: rule.id, body: { is_active: !rule.is_active } },
      {
        onSuccess: () => {
          toast.success(`Rule ${rule.is_active ? 'disabled' : 'enabled'}`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Rule removed'),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Box sx={{ fontWeight: 600, fontSize: 16 }}>Notification & Dispatch Rules</Box>
          <Box sx={{ fontSize: 13, color: 'text.secondary' }}>
            Configure event dispatch channels, project scope, and role recipients
          </Box>
        </Box>
        {canManage && (
          <Button startIcon={<AddIcon />} size="small" onClick={openAddModal}>
            Add Rule
          </Button>
        )}
      </Box>

      {isError && (
        <Alert severity="error">
          Failed to load notification rules: {getErrorMessage(error)}
        </Alert>
      )}

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 740 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Trigger Event
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Channel
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Project
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Target Role
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Status
                </TableCell>
                {canManage && (
                  <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                    Actions
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canManage ? 6 : 5} sx={{ borderBottom: 0 }}>
                    <EmptyState title="No notification rules" description="Configure alert rules for events" />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>
                      <Chip label={row.event_type} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                      <Chip
                        label={row.target_channel}
                        size="small"
                        color={row.target_channel === 'EMAIL' ? 'primary' : 'default'}
                        sx={{ fontSize: 11, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                      {row.project_id ? projectNameById.get(row.project_id) ?? row.project_id : 'All Projects'}
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                      {row.target_role_id
                        ? roleNameById.get(row.target_role_id) ?? row.target_role_id
                        : 'Tenant Admins (Default)'}
                    </TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      {canManage ? (
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                          <Switch
                            size="small"
                            checked={row.is_active}
                            disabled={updateMutation.isPending}
                            onChange={() => handleToggleActive(row)}
                            slotProps={{ input: { 'aria-label': `Toggle rule ${row.event_type}` } }}
                          />
                          <Chip
                            label={row.is_active ? 'Active' : 'Disabled'}
                            size="small"
                            color={row.is_active ? 'success' : 'default'}
                            sx={{ fontSize: 10.5, height: 20 }}
                          />
                        </Box>
                      ) : (
                        <Chip
                          label={row.is_active ? 'Active' : 'Disabled'}
                          size="small"
                          color={row.is_active ? 'success' : 'default'}
                          sx={{ fontSize: 11, height: 22 }}
                        />
                      )}
                    </TableCell>
                    {canManage && (
                      <TableCell align="right" sx={{ py: 1.5 }}>
                        <IconButton
                          size="small"
                          aria-label={`Edit rule ${row.event_type}`}
                          onClick={() => openEditModal(row)}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          color="error"
                          aria-label={`Delete rule ${row.event_type}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDelete(row.id)}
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

      {canManage && (
        <Modal
          open={modalOpen}
          onClose={closeModal}
          title={editingRule ? 'Edit Notification Rule' : 'Configure Notification Rule'}
          width={480}
        >
          <Box component="form" noValidate onSubmit={handleSave} sx={{ display: 'grid', gap: 2.5 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            <FormControl size="small" fullWidth>
              <InputLabel>Event Type</InputLabel>
              <Select
                label="Event Type"
                value={form.event_type}
                onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))}
              >
                {EVENT_TYPES.map((evt) => (
                  <MenuItem key={evt} value={evt}>
                    {evt}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel>Channel</InputLabel>
              <Select
                label="Channel"
                value={form.target_channel}
                onChange={(e) => setForm((f) => ({ ...f, target_channel: e.target.value }))}
              >
                {CHANNELS.map((ch) => (
                  <MenuItem key={ch} value={ch}>
                    {ch}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel shrink>Project Scope</InputLabel>
              <Select
                displayEmpty
                notched
                label="Project Scope"
                value={form.project_id}
                onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))}
              >
                <MenuItem value="">
                  <em>All Projects</em>
                </MenuItem>
                {projects.map((proj) => (
                  <MenuItem key={proj.id} value={proj.id}>
                    {proj.name} {proj.key ? `(${proj.key})` : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel shrink>Target Role</InputLabel>
              <Select
                displayEmpty
                notched
                label="Target Role"
                value={form.target_role_id}
                onChange={(e) => setForm((f) => ({ ...f, target_role_id: e.target.value }))}
              >
                <MenuItem value="">
                  <em>Tenant Admins (Default)</em>
                </MenuItem>
                {roles.map((role) => (
                  <MenuItem key={role.id} value={role.id}>
                    {role.role_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControlLabel
              control={
                <Switch
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
              }
              label="Rule Active"
            />

            <ModalActions
              onCancel={closeModal}
              submitLabel={editingRule ? 'Save Changes' : 'Save Rule'}
              loading={saving}
            />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
