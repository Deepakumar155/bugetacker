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
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import TextField from '@mui/material/TextField';
import DeleteIcon from '@mui/icons-material/Delete';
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
import {
  useNotificationRulesList,
  useCreateNotificationRule,
  useDeleteNotificationRule,
} from '../hooks/useSettingsData';
import type { NotificationRule } from '../types/settings.types';

const EVENT_TYPES = [
  'ISSUE_CREATED',
  'ISSUE_UPDATED',
  'ISSUE_ASSIGNED',
  'TEST_RUN_COMPLETED',
  'APPROVAL_REQUESTED',
];

const CHANNELS = ['EMAIL', 'IN_APP', 'SLACK', 'WEBHOOK'];

export default function NotificationRulesTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManage = canAny(PERMISSIONS.notificationRulesManage);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    event_type: 'ISSUE_CREATED',
    channel: 'EMAIL',
    role_filter: '',
  });

  const { data = [], isLoading } = useNotificationRulesList();
  const createMutation = useCreateNotificationRule();
  const deleteMutation = useDeleteNotificationRule();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate(
      {
        event_type: form.event_type,
        channel: form.channel,
        role_filter: form.role_filter.trim() || undefined,
        is_active: true,
      },
      {
        onSuccess: () => {
          toast.success('Notification rule configured');
          setAddOpen(false);
          setForm({ event_type: 'ISSUE_CREATED', channel: 'EMAIL', role_filter: '' });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id, {
      onSuccess: () => toast.success('Rule removed'),
      onError: (err) => toast.error(getErrorMessage(err)),
    });
  };

  const rows = (data as NotificationRule[]) || [];

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Box sx={{ fontWeight: 600, fontSize: 16 }}>Notification & Dispatch Rules</Box>
          <Box sx={{ fontSize: 13, color: 'text.secondary' }}>
            Configure event dispatch channels, role recipients, and alert preferences
          </Box>
        </Box>
        {canManage && (
          <Button startIcon={<AddIcon />} size="small" onClick={() => setAddOpen(true)}>
            Add Rule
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
                  Trigger Event
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 140 }}>
                  Channel
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Target Role Filter
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                  Status
                </TableCell>
                {canManage && (
                  <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 80 }}>
                    Action
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canManage ? 5 : 4} sx={{ borderBottom: 0 }}>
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
                        label={row.channel}
                        size="small"
                        color={row.channel === 'EMAIL' ? 'primary' : 'default'}
                        sx={{ fontSize: 11, height: 22 }}
                      />
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                      {row.role_filter || 'All Members'}
                    </TableCell>
                    <TableCell sx={{ py: 1.5 }}>
                      <Chip
                        label={row.is_active ? 'Active' : 'Disabled'}
                        size="small"
                        color={row.is_active ? 'success' : 'default'}
                        sx={{ fontSize: 11, height: 22 }}
                      />
                    </TableCell>
                    {canManage && (
                      <TableCell sx={{ py: 1.5 }}>
                        <IconButton size="small" color="error" onClick={() => handleDelete(row.id)}>
                          <DeleteIcon fontSize="small" />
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
        <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Configure Notification Rule" width={460}>
          <Box component="form" noValidate onSubmit={handleCreate} sx={{ display: 'grid', gap: 2.5 }}>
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
                value={form.channel}
                onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value }))}
              >
                {CHANNELS.map((ch) => (
                  <MenuItem key={ch} value={ch}>
                    {ch}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Role Filter (optional)"
              size="small"
              fullWidth
              placeholder="e.g. Developer, QA Lead (blank for all)"
              value={form.role_filter}
              onChange={(e) => setForm((f) => ({ ...f, role_filter: e.target.value }))}
            />

            <ModalActions onCancel={() => setAddOpen(false)} submitLabel="Save Rule" loading={createMutation.isPending} />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
