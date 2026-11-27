'use client';

import { useState, useEffect } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Autocomplete from '@mui/material/Autocomplete';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useCreateTimeLog } from '../hooks/useTimeLogs';
import { useIssues } from '@/features/admin/issues/hooks/useIssues';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { ACTIVITY_TYPE_OPTIONS } from '../types/timesheet.types';
import type { Issue } from '@/features/admin/issues/types/issues.types';

interface Props {
  open: boolean;
  onClose: () => void;
  presetIssue?: { id: string; key?: string; title: string } | null;
}

export default function LogTimeModal({ open, onClose, presetIssue }: Props) {
  const toast = useToast();
  const mutation = useCreateTimeLog();
  const { canAny } = useTenantPermissions();

  const { data: issuesData } = useIssues(
    {
      page: 1,
      limit: 100,
      search: '',
    },
    { enabled: open && canAny([...PERMISSIONS.issuesView, ...PERMISSIONS.timesheetsWrite]) },
  );
  const issueList = (issuesData?.items as Issue[]) ?? [];

  const [selectedIssue, setSelectedIssue] = useState<{ id: string; title: string; issue_key?: string } | null>(null);
  const [spentDate, setSpentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [hours, setHours] = useState('1');
  const [activityType, setActivityType] = useState('Bug Fixing');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (presetIssue) {
      setSelectedIssue(presetIssue);
    } else {
      setSelectedIssue(null);
    }
  }, [presetIssue, open]);

  const handleClose = () => {
    if (!presetIssue) setSelectedIssue(null);
    setSpentDate(new Date().toISOString().slice(0, 10));
    setHours('1');
    setActivityType('Bug Fixing');
    setDescription('');
    setError('');
    mutation.reset();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue?.id) {
      setError('Please select an issue or bug');
      return;
    }
    const parsedHours = parseFloat(hours);
    if (isNaN(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      setError('Hours must be between 0.1 and 24');
      return;
    }

    setError('');
    mutation.mutate(
      {
        issue_id: selectedIssue.id,
        spent_date: spentDate,
        hours: parsedHours,
        activity_type: activityType,
        description: description.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Logged ${parsedHours}h on ${selectedIssue.issue_key || 'issue'}`);
          handleClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      }
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title="Log Work Time" width={520}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        {presetIssue ? (
          <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
            <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Logging time for
            </Typography>
            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
              {presetIssue.key ? `${presetIssue.key} — ` : ''}{presetIssue.title}
            </Typography>
          </Box>
        ) : (
          <Autocomplete
            size="small"
            options={issueList}
            getOptionLabel={(i) => `${i.issue_number ? `[#${i.issue_number}] ` : ''}${i.title}`}
            value={issueList.find((i) => i.id === selectedIssue?.id) ?? null}
            onChange={(_, val) => setSelectedIssue(val ? { id: val.id, title: val.title, issue_key: val.issue_key || String(val.issue_number || '') } : null)}
            renderInput={(params) => <TextField {...params} label="Select Bug / Issue *" placeholder="Search issues..." />}
          />
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <TextField
            label="Date Worked *"
            type="date"
            size="small"
            fullWidth
            value={spentDate}
            onChange={(e) => setSpentDate(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            label="Hours Spent *"
            type="number"
            size="small"
            fullWidth
            placeholder="e.g. 2.5"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            slotProps={{ htmlInput: { min: 0.1, max: 24, step: 0.25 } }}
          />
        </Box>

        <FormControl size="small" fullWidth>
          <InputLabel>Activity Type *</InputLabel>
          <Select
            value={activityType}
            label="Activity Type *"
            onChange={(e) => setActivityType(e.target.value)}
          >
            {ACTIVITY_TYPE_OPTIONS.map((act) => (
              <MenuItem key={act} value={act}>{act}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          label="Work Description / Notes"
          multiline
          rows={3}
          size="small"
          fullWidth
          placeholder="Describe what was investigated, fixed, tested, or reviewed..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <ModalActions onCancel={handleClose} submitLabel="Save Log" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
