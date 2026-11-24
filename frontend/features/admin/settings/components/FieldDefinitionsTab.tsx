'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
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
import Switch from '@mui/material/Switch';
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
import { useFieldDefs, useCreateFieldDef } from '../hooks/useSettingsData';
import type { FieldDefinition } from '../types/settings.types';

const ENTITY_TYPES = ['ISSUE', 'TEST_CASE', 'PROJECT'];
const FIELD_TYPES = ['TEXT', 'NUMBER', 'DATE', 'SELECT', 'BOOLEAN'];

export default function FieldDefinitionsTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.masterDataManage);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    entity_type: 'ISSUE',
    name: '',
    label: '',
    field_type: 'TEXT' as FieldDefinition['field_type'],
    is_required: false,
    options: '',
  });

  const { data = [], isLoading } = useFieldDefs();
  const createMutation = useCreateFieldDef();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim()) return;
    const fieldName = form.name.trim() || form.label.trim().toLowerCase().replace(/\s+/g, '_');
    const optionsArray = form.options.trim()
      ? form.options.split(',').map((o) => o.trim()).filter(Boolean)
      : undefined;

    createMutation.mutate(
      {
        entity_type: form.entity_type,
        name: fieldName,
        label: form.label.trim(),
        field_type: form.field_type,
        is_required: form.is_required,
        options: optionsArray,
      },
      {
        onSuccess: () => {
          toast.success(`Custom field "${form.label}" created`);
          setAddOpen(false);
          setForm({ entity_type: 'ISSUE', name: '', label: '', field_type: 'TEXT', is_required: false, options: '' });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const rows = (data as FieldDefinition[]) || [];

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Box sx={{ fontWeight: 600, fontSize: 16 }}>Custom Field Definitions</Box>
          <Box sx={{ fontSize: 13, color: 'text.secondary' }}>
            Extend issues, bugs, and test specifications with dynamic tenant-level attributes
          </Box>
        </Box>
        {canManage && (
          <Button startIcon={<AddIcon />} size="small" onClick={() => setAddOpen(true)}>
            Add Field
          </Button>
        )}
      </Box>

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Entity
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Field Label
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Field Name
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Type
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Required
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} sx={{ borderBottom: 0 }}>
                    <EmptyState title="No custom fields" description="Define custom fields to capture specialized tenant data" />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.entity_type}</TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{row.label}</TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, fontFamily: 'monospace' }}>{row.name}</TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      <Chip label={row.field_type} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                      {row.is_required ? (
                        <Chip label="Required" size="small" color="primary" sx={{ fontSize: 11, height: 22 }} />
                      ) : (
                        <Box sx={{ color: 'text.secondary' }}>Optional</Box>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {canManage && (
        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Custom Field" width={480}>
          <Box component="form" noValidate onSubmit={handleSave} sx={{ display: 'grid', gap: 2.5 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <FormControl size="small" fullWidth>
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

              <FormControl size="small" fullWidth>
                <InputLabel>Field Type</InputLabel>
                <Select
                  label="Field Type"
                  value={form.field_type}
                  onChange={(e) => setForm((f) => ({ ...f, field_type: e.target.value as FieldDefinition['field_type'] }))}
                >
                  {FIELD_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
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
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            />

            <TextField
              label="Field Name (slug)"
              size="small"
              fullWidth
              placeholder="e.g. browser_version (auto-generated if empty)"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />

            {form.field_type === 'SELECT' && (
              <TextField
                label="Options (comma-separated)"
                size="small"
                fullWidth
                placeholder="e.g. Chrome, Firefox, Safari, Edge"
                value={form.options}
                onChange={(e) => setForm((f) => ({ ...f, options: e.target.value }))}
              />
            )}

            <FormControlLabel
              control={
                <Switch
                  checked={form.is_required}
                  onChange={(e) => setForm((f) => ({ ...f, is_required: e.target.checked }))}
                />
              }
              label="Is Required Field"
            />

            <ModalActions onCancel={() => setAddOpen(false)} submitLabel="Create Field" loading={createMutation.isPending} />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
