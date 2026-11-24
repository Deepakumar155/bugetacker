'use client';

import { useState } from 'react';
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
import Switch from '@mui/material/Switch';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import {
  useFieldDefs,
  useCreateFieldDef,
  useUpdateFieldDef,
  useToggleFieldDef,
  useDeleteFieldDef,
} from '../hooks/useSettingsData';
import type { FieldDefinition, FieldDataType } from '../types/settings.types';

const ENTITY_FILTERS = ['ALL', 'ISSUE', 'BUG', 'TEST_CASE'] as const;
const ENTITY_TYPES = ['ISSUE', 'BUG', 'TEST_CASE'] as const;
const FIELD_TYPES: Array<{ value: FieldDataType; label: string }> = [
  { value: 'STRING', label: 'STRING — Text' },
  { value: 'INTEGER', label: 'INTEGER — Whole Number' },
  { value: 'DECIMAL', label: 'DECIMAL — Decimal' },
  { value: 'SINGLE_SELECT', label: 'SINGLE_SELECT — Dropdown' },
  { value: 'MULTI_SELECT', label: 'MULTI_SELECT — Multi-Select' },
  { value: 'BOOLEAN', label: 'BOOLEAN — Yes / No' },
  { value: 'DATE', label: 'DATE — Date' },
  { value: 'URL', label: 'URL — URL' },
];
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,49}$/;

function toFieldKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+$/g, '')
    .slice(0, 50);
}

export default function FieldDefinitionsTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.masterDataManage);

  const [selectedEntity, setSelectedEntity] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<FieldDefinition | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    entity_type: 'ISSUE',
    field_key: '',
    field_label: '',
    field_type: 'STRING' as FieldDataType,
    is_required: false,
    sort_order: 10,
    optionsText: '',
  });

  const { data: rows = [], isLoading, isError, error } = useFieldDefs(
    selectedEntity !== 'ALL' ? { entity_type: selectedEntity } : undefined,
  );
  const createMutation = useCreateFieldDef();
  const updateMutation = useUpdateFieldDef();
  const toggleMutation = useToggleFieldDef();
  const deleteMutation = useDeleteFieldDef();

  const openAddModal = () => {
    setEditingField(null);
    setFormError('');
    setForm({
      entity_type: selectedEntity !== 'ALL' ? selectedEntity : 'ISSUE',
      field_key: '',
      field_label: '',
      field_type: 'STRING',
      is_required: false,
      sort_order: 10,
      optionsText: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (field: FieldDefinition) => {
    setEditingField(field);
    setFormError('');
    setForm({
      entity_type: field.entity_type,
      field_key: field.field_key,
      field_label: field.field_label,
      field_type: field.field_type,
      is_required: field.is_required,
      sort_order: field.sort_order ?? 0,
      optionsText: (field.validation_rules?.allowed_options ?? []).join(', '),
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingField(null);
    setFormError('');
  };

  const isSelectType = form.field_type === 'SINGLE_SELECT' || form.field_type === 'MULTI_SELECT';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const fieldLabel = form.field_label.trim();
    if (!fieldLabel) {
      setFormError('Field label is required.');
      return;
    }

    const sortOrder = Number(form.sort_order);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setFormError('Sort order must be a whole number greater than or equal to 0.');
      return;
    }

    const allowedOptions = form.optionsText
      .split(',')
      .map((opt) => opt.trim())
      .filter(Boolean);

    if (isSelectType && allowedOptions.length === 0) {
      setFormError('Select fields require at least one comma-separated option.');
      return;
    }

    const baseRules = { ...(editingField?.validation_rules ?? {}) };
    if (isSelectType) {
      baseRules.allowed_options = allowedOptions;
    } else {
      delete baseRules.allowed_options;
    }

    setFormError('');

    if (editingField) {
      updateMutation.mutate(
        {
          id: editingField.id,
          body: {
            field_label: fieldLabel,
            is_required: form.is_required,
            sort_order: sortOrder,
            validation_rules: baseRules,
          },
        },
        {
          onSuccess: () => {
            toast.success(`Custom field "${fieldLabel}" updated`);
            closeModal();
          },
          onError: (err) => setFormError(getErrorMessage(err)),
        },
      );
      return;
    }

    const resolvedKey = toFieldKey(form.field_key || fieldLabel);
    if (!KEY_PATTERN.test(resolvedKey)) {
      setFormError(
        'Field key must start with a lowercase letter, be at least 2 characters, and contain only a-z, 0-9, and underscores.',
      );
      return;
    }

    createMutation.mutate(
      {
        entity_type: form.entity_type,
        field_key: resolvedKey,
        field_label: fieldLabel,
        field_type: form.field_type,
        is_required: form.is_required,
        sort_order: sortOrder,
        validation_rules: baseRules,
      },
      {
        onSuccess: () => {
          toast.success(`Custom field "${fieldLabel}" created`);
          closeModal();
        },
        onError: (err) => setFormError(getErrorMessage(err)),
      },
    );
  };

  const handleToggle = (field: FieldDefinition) => {
    toggleMutation.mutate(field.id, {
      onSuccess: () => {
        toast.success(
          `Custom field "${field.field_label}" ${field.is_active ? 'deactivated' : 'activated'}`,
        );
      },
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const handleDelete = (field: FieldDefinition) => {
    deleteMutation.mutate(field.id, {
      onSuccess: (res) => toast.success(res.message || `Deleted "${field.field_label}"`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'grid', gap: 1 }}>
          <Box>
            <Box sx={{ fontWeight: 600, fontSize: 16 }}>Custom Field Definitions</Box>
            <Box sx={{ fontSize: 13, color: 'text.secondary' }}>
              Extend issues, bugs, and test cases with dynamic tenant-level attributes
            </Box>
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
        </Box>
        {canManage && (
          <Button startIcon={<AddIcon />} size="small" onClick={openAddModal}>
            Add Field
          </Button>
        )}
      </Box>

      {isError && (
        <Alert severity="error">
          Failed to load custom fields: {getErrorMessage(error)}
        </Alert>
      )}

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Entity
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Field Label
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Field Key
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Type
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 105 }}>
                  Required
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                  Status
                </TableCell>
                {canManage && (
                  <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                    Actions
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canManage ? 7 : 6} sx={{ borderBottom: 0 }}>
                    <EmptyState title="No custom fields" description="Define custom fields to capture specialized tenant data" />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const isTenantOwned = Boolean(row.tenant_id);
                  const allowedOpts = row.validation_rules?.allowed_options;
                  return (
                    <TableRow key={row.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.entity_type}</TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{row.field_label}</TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, fontFamily: 'monospace' }}>{row.field_key}</TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Box sx={{ display: 'grid', gap: 0.5 }}>
                          <Box>
                            <Chip label={row.field_type} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                          </Box>
                          {allowedOpts && allowedOpts.length > 0 && (
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                              Options: {allowedOpts.join(', ')}
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        {row.is_required ? (
                          <Chip label="Required" size="small" color="primary" sx={{ fontSize: 11, height: 22 }} />
                        ) : (
                          <Box sx={{ color: 'text.secondary' }}>Optional</Box>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Chip
                          label={row.is_active ? 'Active' : 'Inactive'}
                          size="small"
                          color={row.is_active ? 'success' : 'default'}
                          sx={{ fontSize: 11, height: 22 }}
                        />
                      </TableCell>
                      {canManage && (
                        <TableCell align="right" sx={{ py: 1.5 }}>
                          {isTenantOwned ? (
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                              <IconButton
                                size="small"
                                aria-label={`Edit ${row.field_label}`}
                                onClick={() => openEditModal(row)}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                              <Switch
                                size="small"
                                checked={row.is_active}
                                disabled={toggleMutation.isPending}
                                onChange={() => handleToggle(row)}
                                slotProps={{ input: { 'aria-label': `Toggle ${row.field_label}` } }}
                              />
                              <IconButton
                                size="small"
                                color="error"
                                aria-label={`Delete ${row.field_label}`}
                                disabled={deleteMutation.isPending}
                                onClick={() => handleDelete(row)}
                              >
                                <DeleteOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          ) : (
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Global</Typography>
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

      {canManage && (
        <Modal
          open={modalOpen}
          onClose={closeModal}
          title={editingField ? 'Edit Custom Field' : 'Add Custom Field'}
          width={500}
        >
          <Box component="form" noValidate onSubmit={handleSave} sx={{ display: 'grid', gap: 2.5 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <FormControl size="small" fullWidth disabled={Boolean(editingField)}>
                <InputLabel>Entity Type</InputLabel>
                <Select
                  label="Entity Type"
                  value={form.entity_type}
                  onChange={(e) => setForm((f) => ({ ...f, entity_type: e.target.value }))}
                >
                  {ENTITY_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl size="small" fullWidth disabled={Boolean(editingField)}>
                <InputLabel>Field Type</InputLabel>
                <Select
                  label="Field Type"
                  value={form.field_type}
                  onChange={(e) => setForm((f) => ({ ...f, field_type: e.target.value as FieldDataType }))}
                >
                  {FIELD_TYPES.map((t) => (
                    <MenuItem key={t.value} value={t.value}>
                      {t.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <TextField
              label="Field Label *"
              size="small"
              fullWidth
              placeholder="e.g. Browser Version"
              value={form.field_label}
              onChange={(e) => setForm((f) => ({ ...f, field_label: e.target.value }))}
            />

            <TextField
              label="Field Key (slug)"
              size="small"
              fullWidth
              disabled={Boolean(editingField)}
              placeholder="e.g. browser_version (auto-generated if empty)"
              helperText="Lowercase letters, numbers, and underscores (must start with a letter)"
              value={form.field_key}
              onChange={(e) => setForm((f) => ({ ...f, field_key: e.target.value }))}
            />

            {isSelectType && (
              <TextField
                label="Allowed Options (comma-separated) *"
                size="small"
                fullWidth
                placeholder="e.g. Chrome, Firefox, Safari, Edge"
                value={form.optionsText}
                onChange={(e) => setForm((f) => ({ ...f, optionsText: e.target.value }))}
              />
            )}

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, alignItems: 'center' }}>
              <TextField
                label="Sort Order"
                size="small"
                type="number"
                fullWidth
                slotProps={{ htmlInput: { min: 0 } }}
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: Number(e.target.value) }))}
              />

              <FormControlLabel
                control={
                  <Switch
                    checked={form.is_required}
                    onChange={(e) => setForm((f) => ({ ...f, is_required: e.target.checked }))}
                  />
                }
                label="Required Field"
              />
            </Box>

            <ModalActions
              onCancel={closeModal}
              submitLabel={editingField ? 'Save Changes' : 'Create Field'}
              loading={saving}
            />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
