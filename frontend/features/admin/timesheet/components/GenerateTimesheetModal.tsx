'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useGenerateTimesheet } from '../hooks/useTimeLogs';

interface Props {
  open: boolean;
  onClose: () => void;
}

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(date.setDate(diff));
}

function getSunday(d: Date): Date {
  const mon = getMonday(d);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return sun;
}

export default function GenerateTimesheetModal({ open, onClose }: Props) {
  const toast = useToast();
  const mutation = useGenerateTimesheet();

  const [periodStart, setPeriodStart] = useState(() => getMonday(new Date()).toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(() => getSunday(new Date()).toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [error, setError] = useState('');

  const handlePreset = (type: 'current_week' | 'last_week' | 'this_month' | 'last_month') => {
    const today = new Date();
    if (type === 'current_week') {
      setPeriodStart(getMonday(today).toISOString().slice(0, 10));
      setPeriodEnd(getSunday(today).toISOString().slice(0, 10));
    } else if (type === 'last_week') {
      const prevWeek = new Date(today);
      prevWeek.setDate(today.getDate() - 7);
      setPeriodStart(getMonday(prevWeek).toISOString().slice(0, 10));
      setPeriodEnd(getSunday(prevWeek).toISOString().slice(0, 10));
    } else if (type === 'this_month') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      setPeriodStart(start.toISOString().slice(0, 10));
      setPeriodEnd(end.toISOString().slice(0, 10));
    } else if (type === 'last_month') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      setPeriodStart(start.toISOString().slice(0, 10));
      setPeriodEnd(end.toISOString().slice(0, 10));
    }
  };

  const handleClose = () => {
    setError('');
    setNotes('');
    setAutoSubmit(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodStart || !periodEnd) {
      setError('Both period start and end dates are required.');
      return;
    }
    if (periodStart > periodEnd) {
      setError('Period start date must be before or equal to period end date.');
      return;
    }

    setError('');
    try {
      await mutation.mutateAsync({
        period_start: periodStart,
        period_end: periodEnd,
        notes: notes.trim() || undefined,
        auto_submit: autoSubmit,
      });
      toast.success('Timesheet generated successfully!');
      handleClose();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Generate Periodic Timesheet"
      subtitle="Aggregate your logged hours into a timesheet for a specific date range."
      width={600}
    >
      <Box component="form" onSubmit={handleSubmit} sx={{ pt: 1 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Quick Presets:
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, mb: 2.5, flexWrap: 'wrap' }}>
          <Button size="small" variant="outlined" onClick={() => handlePreset('current_week')}>
            Current Week
          </Button>
          <Button size="small" variant="outlined" onClick={() => handlePreset('last_week')}>
            Last Week
          </Button>
          <Button size="small" variant="outlined" onClick={() => handlePreset('this_month')}>
            This Month
          </Button>
          <Button size="small" variant="outlined" onClick={() => handlePreset('last_month')}>
            Last Month
          </Button>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 2 }}>
          <TextField
            label="Period Start"
            type="date"
            fullWidth
            required
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            label="Period End"
            type="date"
            fullWidth
            required
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Box>

        <TextField
          label="Notes (Optional)"
          multiline
          rows={3}
          fullWidth
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="E.g., Sprint 24 deliverables and bug fixing milestone completed."
          sx={{ mb: 2 }}
        />

        <FormControlLabel
          control={
            <Checkbox
              checked={autoSubmit}
              onChange={(e) => setAutoSubmit(e.target.checked)}
              color="primary"
            />
          }
          label="Submit for approval immediately upon generation"
          sx={{ mb: 1 }}
        />

        <ModalActions
          onCancel={handleClose}
          submitLabel="Generate Timesheet"
          loading={mutation.isPending}
        />
      </Box>
    </Modal>
  );
}
