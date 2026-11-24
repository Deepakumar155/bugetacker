'use client';

import { useState } from 'react';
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
import { useMasterData, useCreateMasterDataOption } from '../hooks/useSettingsData';
import type { MasterDataOption } from '../types/settings.types';

const CATEGORIES = ['ALL', 'PRIORITY', 'SEVERITY', 'ISSUE_TYPE', 'TEST_STATUS', 'EXECUTION_TYPE'];

export default function MasterDataTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.masterDataManage);

  const [selectedCat, setSelectedCat] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'PRIORITY',
    name: '',
    code: '',
    color: '#3b82f6',
    display_order: 1,
  });

  const { data = [], isLoading } = useMasterData(
    selectedCat !== 'ALL' ? { category: selectedCat } : undefined
  );
  const createMutation = useCreateMasterDataOption();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    createMutation.mutate(
      {
        category: form.category,
        name: form.name.trim(),
        code: form.code.trim() || form.name.trim().toUpperCase().replace(/\s+/g, '_'),
        color: form.color,
        display_order: Number(form.display_order),
      },
      {
        onSuccess: () => {
          toast.success(`Option "${form.name}" added`);
          setAddOpen(false);
          setForm({ category: 'PRIORITY', name: '', code: '', color: '#3b82f6', display_order: 1 });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const rows = (data as MasterDataOption[]) || [];

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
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
        {canManage && (
          <Button startIcon={<AddIcon />} size="small" onClick={() => setAddOpen(true)}>
            Add Option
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
                  Category
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Name
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Code
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 120 }}>
                  Color
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                  Order
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} sx={{ borderBottom: 0 }}>
                    <EmptyState title="No master data options" description="Add customizable categories and statuses" />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.category}</TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{row.name}</TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, fontFamily: 'monospace' }}>{row.code}</TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ width: 16, height: 16, borderRadius: '50%', bgcolor: row.color || '#6b7280' }} />
                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{row.color || '—'}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>{row.display_order}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {canManage && (
        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Master Data Option" width={480}>
          <Box component="form" noValidate onSubmit={handleSave} sx={{ display: 'grid', gap: 2.5 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Category</InputLabel>
              <Select
                label="Category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CATEGORIES.filter((c) => c !== 'ALL').map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Name *"
              size="small"
              fullWidth
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />

            <TextField
              label="Code (optional)"
              size="small"
              fullWidth
              placeholder="e.g. CRITICAL"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <TextField
                label="Color Hex"
                size="small"
                fullWidth
                value={form.color}
                onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              />
              <TextField
                label="Display Order"
                size="small"
                type="number"
                fullWidth
                value={form.display_order}
                onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              />
            </Box>

            <ModalActions onCancel={() => setAddOpen(false)} submitLabel="Add Option" loading={createMutation.isPending} />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
