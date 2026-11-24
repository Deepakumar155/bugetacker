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
import {
  useWorkflowsList,
  useWorkflowStatesList,
  useCreateWorkflow,
  useAddWorkflowState,
} from '../hooks/useSettingsData';
import type { Workflow, WorkflowState } from '../types/settings.types';

const SCOPES = ['ISSUE', 'BUG', 'TEST_EXECUTION'];

export default function WorkflowsTab() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canManageWorkflows = canAny(PERMISSIONS.workflowsManage);

  const [selectedWf, setSelectedWf] = useState<Workflow | null>(null);
  const [createWfOpen, setCreateWfOpen] = useState(false);
  const [addStateOpen, setAddStateOpen] = useState(false);

  const [wfForm, setWfForm] = useState({
    name: '',
    scope: 'ISSUE',
    is_default: false,
  });

  const [stateForm, setStateForm] = useState({
    name: '',
    category: 'OPEN',
    color: '#3b82f6',
    is_initial: false,
    is_terminal: false,
    display_order: 1,
  });

  const { data: workflows = [], isLoading: loadingWorkflows } = useWorkflowsList();
  const { data: states = [], isLoading: loadingStates } = useWorkflowStatesList(selectedWf?.id ?? null);

  const createWfMutation = useCreateWorkflow();
  const addStateMutation = useAddWorkflowState(selectedWf?.id ?? '');

  const handleCreateWf = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfForm.name.trim()) return;
    createWfMutation.mutate(
      {
        name: wfForm.name.trim(),
        scope: wfForm.scope,
        is_default: wfForm.is_default,
      },
      {
        onSuccess: () => {
          toast.success(`Workflow "${wfForm.name}" created`);
          setCreateWfOpen(false);
          setWfForm({ name: '', scope: 'ISSUE', is_default: false });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const handleAddState = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWf || !stateForm.name.trim()) return;
    addStateMutation.mutate(
      {
        name: stateForm.name.trim(),
        category: stateForm.category,
        color: stateForm.color,
        is_initial: stateForm.is_initial,
        is_terminal: stateForm.is_terminal,
        display_order: Number(stateForm.display_order),
      },
      {
        onSuccess: () => {
          toast.success(`State "${stateForm.name}" added`);
          setAddStateOpen(false);
          setStateForm({ name: '', category: 'OPEN', color: '#3b82f6', is_initial: false, is_terminal: false, display_order: 1 });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      }
    );
  };

  const wfRows = (workflows as Workflow[]) || [];
  const stateRows = (states as WorkflowState[]) || [];

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, alignItems: 'start' }}>
        {/* Workflows List */}
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 16 }}>Workflows</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Configurable lifecycle engines</Typography>
            </Box>
            {canManageWorkflows && (
              <Button startIcon={<AddIcon />} size="small" onClick={() => setCreateWfOpen(true)}>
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
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                      Scope
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 90 }}>
                      Default
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {wfRows.length === 0 && !loadingWorkflows ? (
                    <TableRow>
                      <TableCell colSpan={3} sx={{ borderBottom: 0 }}>
                        <EmptyState title="No workflows" description="Add a workflow to define entity state machines" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    wfRows.map((wf) => (
                      <TableRow
                        key={wf.id}
                        hover
                        selected={selectedWf?.id === wf.id}
                        onClick={() => setSelectedWf(wf)}
                        sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                      >
                        <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{wf.name}</TableCell>
                        <TableCell sx={{ py: 1.5 }}>
                          <Chip label={wf.scope} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                        </TableCell>
                        <TableCell sx={{ py: 1.5 }}>
                          {wf.is_default && <Chip label="Default" size="small" color="primary" sx={{ fontSize: 10, height: 20 }} />}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>

        {/* States of Selected Workflow */}
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 16 }}>
                {selectedWf ? `States: ${selectedWf.name}` : 'Workflow States'}
              </Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                {selectedWf ? 'Configured states and colors for this workflow' : 'Select a workflow on the left'}
              </Typography>
            </Box>
            {selectedWf && canManageWorkflows && (
              <Button startIcon={<AddIcon />} size="small" onClick={() => setAddStateOpen(true)}>
                Add State
              </Button>
            )}
          </Box>

          <Card sx={{ position: 'relative', overflow: 'hidden' }}>
            {loadingStates && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                      State Name
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 100 }}>
                      Color
                    </TableCell>
                    <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                      Type
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!selectedWf ? (
                    <TableRow>
                      <TableCell colSpan={3} sx={{ borderBottom: 0, py: 4, textAlign: 'center', color: 'text.secondary' }}>
                        Select a workflow to view and manage its states
                      </TableCell>
                    </TableRow>
                  ) : stateRows.length === 0 && !loadingStates ? (
                    <TableRow>
                      <TableCell colSpan={3} sx={{ borderBottom: 0 }}>
                        <EmptyState title="No states configured" description="Add states to define the workflow lifecycle" />
                      </TableCell>
                    </TableRow>
                  ) : (
                    stateRows.map((st) => (
                      <TableRow key={st.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>{st.name}</TableCell>
                        <TableCell sx={{ py: 1.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: st.color || '#6b7280' }} />
                            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{st.color || '—'}</Typography>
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
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      </Box>

      {/* Modal: Create Workflow */}
      {canManageWorkflows && (
        <Modal open={createWfOpen} onClose={() => setCreateWfOpen(false)} title="Create New Workflow" width={460}>
          <Box component="form" noValidate onSubmit={handleCreateWf} sx={{ display: 'grid', gap: 2.5 }}>
            <TextField
              label="Workflow Name *"
              size="small"
              fullWidth
              placeholder="e.g. Standard Bug Lifecycle"
              value={wfForm.name}
              onChange={(e) => setWfForm((f) => ({ ...f, name: e.target.value }))}
            />

            <FormControl size="small" fullWidth>
              <InputLabel>Scope</InputLabel>
              <Select
                label="Scope"
                value={wfForm.scope}
                onChange={(e) => setWfForm((f) => ({ ...f, scope: e.target.value }))}
              >
                {SCOPES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {s}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControlLabel
              control={
                <Switch
                  checked={wfForm.is_default}
                  onChange={(e) => setWfForm((f) => ({ ...f, is_default: e.target.checked }))}
                />
              }
              label="Set as default workflow for this scope"
            />

            <ModalActions onCancel={() => setCreateWfOpen(false)} submitLabel="Create Workflow" loading={createWfMutation.isPending} />
          </Box>
        </Modal>
      )}

      {/* Modal: Add State */}
      {canManageWorkflows && (
        <Modal open={addStateOpen} onClose={() => setAddStateOpen(false)} title="Add Workflow State" width={460}>
          <Box component="form" noValidate onSubmit={handleAddState} sx={{ display: 'grid', gap: 2.5 }}>
            <TextField
              label="State Name *"
              size="small"
              fullWidth
              placeholder="e.g. In Review"
              value={stateForm.name}
              onChange={(e) => setStateForm((f) => ({ ...f, name: e.target.value }))}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <TextField
                label="Color Hex"
                size="small"
                fullWidth
                value={stateForm.color}
                onChange={(e) => setStateForm((f) => ({ ...f, color: e.target.value }))}
              />
              <TextField
                label="Display Order"
                size="small"
                type="number"
                fullWidth
                value={stateForm.display_order}
                onChange={(e) => setStateForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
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
                    onChange={(e) => setStateForm((f) => ({ ...f, is_terminal: e.target.checked }))}
                  />
                }
                label="Terminal State"
              />
            </Box>

            <ModalActions onCancel={() => setAddStateOpen(false)} submitLabel="Add State" loading={addStateMutation.isPending} />
          </Box>
        </Modal>
      )}
    </Box>
  );
}
