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
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import IconButton from '@mui/material/IconButton';
import MuiButton from '@mui/material/Button';
import Switch from '@mui/material/Switch';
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
import {
  useMasterData,
  useCreateMasterDataOption,
  useCustomizeMasterDataOption,
  useDeleteMasterDataOption,
  useRestoreMasterDataDefaults,
} from '../hooks/useSettingsData';
import type { MasterDataOption } from '../types/settings.types';

const CATEGORIES = ['ALL', 'PRIORITY', 'SEVERITY', 'ISSUE_TYPE', 'TEST_STATUS', 'EXECUTION_TYPE'] as const;
const EDITABLE_CATEGORIES = ['PRIORITY', 'SEVERITY', 'ISSUE_TYPE', 'TEST_STATUS', 'EXECUTION_TYPE'] as const;
const CODE_PATTERN = /^[A-Z0-9_-]+$/;
const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

function toOptionCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export default function MasterDataTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.masterDataManage);

  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [showHidden, setShowHidden] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<MasterDataOption | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    category: 'PRIORITY',
    display_name: '',
    code: '',
    color_hex: '#3B82F6',
    sort_order: 10,
  });

  const queryParams: Record<string, unknown> = {};
  if (selectedCat !== 'ALL') queryParams.category = selectedCat;
  if (showHidden) queryParams.include_inactive = true;

  const { data: rows = [], isLoading, isError, error } = useMasterData(
    Object.keys(queryParams).length > 0 ? queryParams : undefined,
  );
  const createMutation = useCreateMasterDataOption();
  const customizeMutation = useCustomizeMasterDataOption();
  const deleteMutation = useDeleteMasterDataOption();
  const restoreDefaultsMutation = useRestoreMasterDataDefaults();

  const openAddModal = () => {
    setEditingOption(null);
    setFormError('');
    setForm({
      category: selectedCat !== 'ALL' ? selectedCat : 'PRIORITY',
      display_name: '',
      code: '',
      color_hex: '#3B82F6',
      sort_order: 10,
    });
    setModalOpen(true);
  };

  const openEditModal = (option: MasterDataOption) => {
    setEditingOption(option);
    setFormError('');
    setForm({
      category: option.category,
      display_name: option.display_name,
      code: option.code,
      color_hex: option.color_hex || '#3B82F6',
      sort_order: option.sort_order ?? 0,
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingOption(null);
    setFormError('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const displayName = form.display_name.trim();
    if (!displayName) {
      setFormError('Display name is required.');
      return;
    }

    const cleanHex = form.color_hex.trim().toUpperCase();
    if (cleanHex && !HEX_PATTERN.test(cleanHex)) {
      setFormError('Color hex must be a 6-digit hex value like #3B82F6.');
      return;
    }

    const sortOrder = Number(form.sort_order);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setFormError('Order must be a whole number greater than or equal to 0.');
      return;
    }

    setFormError('');

    if (editingOption) {
      customizeMutation.mutate(
        {
          id: editingOption.id,
          body: {
            display_name: displayName,
            color_hex: cleanHex || null,
            sort_order: sortOrder,
          },
        },
        {
          onSuccess: () => {
            toast.success(`Option "${displayName}" saved`);
            closeModal();
          },
          onError: (err) => setFormError(getErrorMessage(err)),
        },
      );
      return;
    }

    const resolvedCode = toOptionCode(form.code || displayName);
    if (!resolvedCode || !CODE_PATTERN.test(resolvedCode)) {
      setFormError('Code must contain only uppercase letters, numbers, hyphens, or underscores.');
      return;
    }

    createMutation.mutate(
      {
        category: form.category,
        display_name: displayName,
        code: resolvedCode,
        color_hex: cleanHex || null,
        sort_order: sortOrder,
      },
      {
        onSuccess: () => {
          toast.success(`Option "${displayName}" added`);
          closeModal();
        },
        onError: (err) => setFormError(getErrorMessage(err)),
      },
    );
  };

  const handleDelete = (option: MasterDataOption) => {
    deleteMutation.mutate(option.id, {
      onSuccess: (res) => toast.success(res.message || `Removed "${option.display_name}"`),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const handleRestoreSingle = (option: MasterDataOption) => {
    customizeMutation.mutate(
      { id: option.id, body: { is_active: true } },
      {
        onSuccess: () => toast.success(`Option "${option.display_name}" restored`),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const handleRestoreDefaults = () => {
    restoreDefaultsMutation.mutate(
      selectedCat !== 'ALL' ? { category: selectedCat } : undefined,
      {
        onSuccess: (res) => toast.success(res.message),
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const saving = createMutation.isPending || customizeMutation.isPending;

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              onClick={() => setSelectedCat(cat)}
              color={selectedCat === cat ? 'primary' : 'default'}
              variant={selectedCat === cat ? 'filled' : 'outlined'}
              size="small"
              sx={{ fontWeight: selectedCat === cat ? 600 : 400, cursor: 'pointer' }}
            />
          ))}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={showHidden}
                onChange={(e) => setShowHidden(e.target.checked)}
                slotProps={{ input: { 'aria-label': 'Show hidden options' } }}
              />
            }
            label={<Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Show hidden</Typography>}
            sx={{ mr: 0.5 }}
          />
          {canManage && (
            <>
              <MuiButton
                variant="outlined"
                size="small"
                startIcon={<RestoreIcon fontSize="small" />}
                disabled={restoreDefaultsMutation.isPending}
                onClick={handleRestoreDefaults}
                sx={{ textTransform: 'none', fontSize: 12.5 }}
              >
                Restore Defaults
              </MuiButton>
              <Button startIcon={<AddIcon />} size="small" onClick={openAddModal}>
                Add Option
              </Button>
            </>
          )}
        </Box>
      </Box>

      {isError && (
        <Alert severity="error">
          Failed to load master data options: {getErrorMessage(error)}
        </Alert>
      )}

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Category
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Name
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Code
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 130 }}>
                  Color
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 85 }}>
                  Order
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                  Scope
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                  Status
                </TableCell>
                {canManage && (
                  <TableCell align="right" sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 135 }}>
                    Actions
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canManage ? 8 : 7} sx={{ borderBottom: 0 }}>
                    <EmptyState title="No master data options" description="Add customizable categories and statuses or restore defaults" />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const isTenantOwned = Boolean(row.tenant_id);
                  return (
                    <TableRow key={row.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.category}</TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{row.display_name}</TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, fontFamily: 'monospace' }}>{row.code}</TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ width: 16, height: 16, borderRadius: '50%', bgcolor: row.color_hex || '#6b7280', border: '1px solid', borderColor: 'divider' }} />
                          <Typography sx={{ fontSize: 12, fontFamily: 'monospace', color: 'text.secondary' }}>
                            {row.color_hex || '—'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.sort_order}</TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Chip
                          label={isTenantOwned ? 'Custom' : 'Default'}
                          size="small"
                          color={isTenantOwned ? 'primary' : 'default'}
                          variant="outlined"
                          sx={{ fontSize: 11, height: 22 }}
                        />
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
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                            <IconButton
                              size="small"
                              aria-label={`Edit ${row.display_name}`}
                              onClick={() => openEditModal(row)}
                            >
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                            {row.is_active ? (
                              <IconButton
                                size="small"
                                color="error"
                                aria-label={`Delete ${row.display_name}`}
                                disabled={deleteMutation.isPending}
                                onClick={() => handleDelete(row)}
                              >
                                <DeleteOutlinedIcon fontSize="small" />
                              </IconButton>
                            ) : (
                              <MuiButton
                                size="small"
                                variant="text"
                                startIcon={<RestoreIcon fontSize="small" />}
                                disabled={customizeMutation.isPending}
                                onClick={() => handleRestoreSingle(row)}
                                sx={{ textTransform: 'none', fontSize: 11.5, minWidth: 'auto', px: 1 }}
                              >
                                Restore
                              </MuiButton>
                            )}
                          </Box>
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
          title={editingOption ? 'Edit Master Data Option' : 'Add Master Data Option'}
          width={480}
        >
          <Box component="form" noValidate onSubmit={handleSave} sx={{ display: 'grid', gap: 2.5 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            {editingOption && !editingOption.tenant_id && (
              <Alert severity="info">
                Changes apply only to your workspace and will also update your existing records.
              </Alert>
            )}

            <FormControl size="small" fullWidth disabled={Boolean(editingOption)}>
              <InputLabel>Category</InputLabel>
              <Select
                label="Category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {EDITABLE_CATEGORIES.map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Display Name *"
              size="small"
              fullWidth
              value={form.display_name}
              onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
            />

            <TextField
              label="Code (optional)"
              size="small"
              fullWidth
              disabled={Boolean(editingOption)}
              placeholder="e.g. CRITICAL (auto-generated if blank)"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, alignItems: 'center' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <input
                  type="color"
                  aria-label="Pick option color"
                  value={HEX_PATTERN.test(form.color_hex) ? form.color_hex : '#3B82F6'}
                  onChange={(e) => setForm((f) => ({ ...f, color_hex: e.target.value.toUpperCase() }))}
                  style={{ width: 38, height: 38, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                />
                <TextField
                  label="Color Hex"
                  size="small"
                  fullWidth
                  placeholder="#3B82F6"
                  value={form.color_hex}
                  onChange={(e) => setForm((f) => ({ ...f, color_hex: e.target.value }))}
                />
              </Box>
              <TextField
                label="Sort Order"
                size="small"
                type="number"
                fullWidth
                slotProps={{ htmlInput: { min: 0 } }}
                value={form.sort_order}
                onChange={(e) => setForm((f) => ({ ...f, sort_order: Number(e.target.value) }))}
              />
            </Box>

            <ModalActions
              onCancel={closeModal}
              submitLabel={editingOption ? 'Save Changes' : 'Add Option'}
              loading={saving}
            />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
