'use client';

import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { getErrorMessage } from '@/lib/api-error';
import type {
  ReportComparisonKey,
  ReportConfigItem,
  ReportConfigPayload,
  ReportFrequency,
  ReportRecipientType,
  ReportSectionKey,
} from '@/api/reports.api';

export const REPORT_SECTIONS: Array<{ key: ReportSectionKey; label: string; desc: string }> = [
  { key: 'bugs_summary', label: 'Bugs Summary', desc: 'Total, open, closed & priority breakdown' },
  { key: 'test_cases_summary', label: 'Test Cases Summary', desc: 'Total test cases in selected scope' },
  { key: 'test_execution', label: 'Test Execution & Runs', desc: 'Runs, passed/failed/blocked & pass rate %' },
  { key: 'sla_compliance', label: 'SLA & Escalations', desc: 'On track, at risk, breached, met & compliance %' },
  { key: 'timesheets', label: 'Timesheets & Effort', desc: 'Logged, estimated & actual hours' },
  { key: 'projects_overview', label: 'Projects Overview', desc: 'Total and active projects' },
];

export const REPORT_COMPARISONS: Array<{ key: ReportComparisonKey; label: string }> = [
  { key: 'bugs_created_vs_resolved', label: 'Bugs Created vs Resolved' },
  { key: 'test_pass_vs_fail', label: 'Test Cases Passed vs Failed' },
  { key: 'sla_met_vs_breached', label: 'SLA Met vs Breached' },
  { key: 'estimated_vs_actual_hours', label: 'Estimated vs Actual Hours' },
  { key: 'bugs_vs_issues', label: 'Bugs vs Issues / Tasks' },
  { key: 'previous_period', label: 'Current Period vs Previous Period' },
  { key: 'project_vs_project', label: 'Project vs Project Comparison' },
];

const WEEKDAYS = [
  { value: 0, label: 'Monday' },
  { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' },
  { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' },
  { value: 5, label: 'Saturday' },
  { value: 6, label: 'Sunday' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  editing: ReportConfigItem | null;
  projects: Array<{ id: string; name: string }>;
  users: Array<{ id: string; first_name?: string | null; last_name?: string | null; email: string; is_active?: boolean }>;
  roles: Array<{ id: string; role_name: string; is_active?: boolean }>;
  onSave: (payload: ReportConfigPayload, editingId?: string) => Promise<void>;
  saving?: boolean;
}

export default function ReportConfigModal({
  open,
  onClose,
  editing,
  projects,
  users,
  roles,
  onSave,
  saving = false,
}: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [sections, setSections] = useState<ReportSectionKey[]>(['bugs_summary', 'test_cases_summary']);
  const [comparisons, setComparisons] = useState<ReportComparisonKey[]>(['bugs_created_vs_resolved']);
  const [dateRangeDays, setDateRangeDays] = useState<string>('7');
  const [frequency, setFrequency] = useState<ReportFrequency>('MANUAL');
  const [scheduleDay, setScheduleDay] = useState<number>(0);
  const [scheduleTime, setScheduleTime] = useState<string>('09:00');
  const [recipientType, setRecipientType] = useState<ReportRecipientType>('NONE');
  const [recipientUserId, setRecipientUserId] = useState<string>('');
  const [recipientRoleId, setRecipientRoleId] = useState<string>('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setName(editing.name);
      setDescription(editing.description || '');
      setProjectIds(editing.project_ids || []);
      setSections(editing.included_sections || []);
      setComparisons(editing.comparisons || []);
      setDateRangeDays(editing.date_range_days ? String(editing.date_range_days) : 'all');
      setFrequency(editing.frequency || 'MANUAL');
      setScheduleDay(editing.schedule_day ?? (editing.frequency === 'MONTHLY' ? 1 : 0));
      setScheduleTime(editing.schedule_time || '09:00');
      setRecipientType(editing.recipient_type || 'NONE');
      setRecipientUserId(editing.recipient_user_id || '');
      setRecipientRoleId(editing.recipient_role_id || '');
      setIsActive(editing.is_active);
    } else {
      setName('');
      setDescription('');
      setProjectIds([]);
      setSections(['bugs_summary', 'test_cases_summary']);
      setComparisons(['bugs_created_vs_resolved']);
      setDateRangeDays('7');
      setFrequency('MANUAL');
      setScheduleDay(0);
      setScheduleTime('09:00');
      setRecipientType('NONE');
      setRecipientUserId('');
      setRecipientRoleId('');
      setIsActive(true);
    }
  }, [open, editing]);

  const toggleSection = (key: ReportSectionKey) => {
    setSections((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleComparison = (key: ReportComparisonKey) => {
    setComparisons((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Report name is required');
      return;
    }
    if (sections.length === 0 && comparisons.length === 0) {
      setError('Select at least one section or comparison block');
      return;
    }
    if (recipientType === 'USER' && !recipientUserId) {
      setError('Please select a person to send the report to');
      return;
    }
    if (recipientType === 'ROLE' && !recipientRoleId) {
      setError('Please select a role to send the report to');
      return;
    }

    setError('');
    try {
      await onSave(
        {
          name: name.trim(),
          description: description.trim() || undefined,
          project_ids: projectIds,
          included_sections: sections,
          comparisons,
          date_range_days: dateRangeDays === 'all' ? null : Number(dateRangeDays),
          frequency,
          schedule_day: frequency === 'WEEKLY' || frequency === 'MONTHLY' ? scheduleDay : null,
          schedule_time: scheduleTime || '09:00',
          recipient_type: recipientType,
          recipient_user_id: recipientType === 'USER' ? recipientUserId : null,
          recipient_role_id: recipientType === 'ROLE' ? recipientRoleId : null,
          is_active: isActive,
        },
        editing?.id,
      );
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit Report Template' : 'Create Configurable Report'} width={760}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1.3fr 1fr' }}>
          <TextField
            label="Report Name"
            size="small"
            required
            fullWidth
            placeholder="e.g. Weekly QA & Bug Digest"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <FormControl size="small" fullWidth>
            <InputLabel>Date Window</InputLabel>
            <Select label="Date Window" value={dateRangeDays} onChange={(e) => setDateRangeDays(e.target.value)}>
              <MenuItem value="7">Last 7 Days</MenuItem>
              <MenuItem value="14">Last 14 Days</MenuItem>
              <MenuItem value="30">Last 30 Days</MenuItem>
              <MenuItem value="90">Last 90 Days</MenuItem>
              <MenuItem value="all">All Time</MenuItem>
            </Select>
          </FormControl>
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <TextField
            label="Description (Optional)"
            size="small"
            fullWidth
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <FormControl size="small" fullWidth>
            <InputLabel>Project Scope (All if empty)</InputLabel>
            <Select
              multiple
              label="Project Scope (All if empty)"
              value={projectIds}
              onChange={(e) => setProjectIds(e.target.value as string[])}
              renderValue={(selected) =>
                selected.length === 0 ? 'All Projects' : `${selected.length} project(s)`
              }
            >
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  <Checkbox checked={projectIds.includes(p.id)} size="small" />
                  {p.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Divider />

        <Box>
          <Typography sx={{ fontSize: 13.5, fontWeight: 700, mb: 1 }}>
            1. What to Include in This Report
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
            {REPORT_SECTIONS.map((sec) => (
              <FormControlLabel
                key={sec.key}
                control={
                  <Checkbox
                    size="small"
                    checked={sections.includes(sec.key)}
                    onChange={() => toggleSection(sec.key)}
                  />
                }
                label={
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{sec.label}</Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{sec.desc}</Typography>
                  </Box>
                }
              />
            ))}
          </Box>
        </Box>

        <Box>
          <Typography sx={{ fontSize: 13.5, fontWeight: 700, mb: 1 }}>
            2. &ldquo;X vs Y&rdquo; Comparison Blocks
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {REPORT_COMPARISONS.map((cmp) => {
              const active = comparisons.includes(cmp.key);
              return (
                <Chip
                  key={cmp.key}
                  label={cmp.label}
                  size="small"
                  clickable
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'filled' : 'outlined'}
                  onClick={() => toggleComparison(cmp.key)}
                  sx={{ fontWeight: 600, fontSize: 12 }}
                />
              );
            })}
          </Box>
        </Box>

        <Divider />

        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>
              3. Automatic Schedule &amp; Delivery
            </Typography>
            <FormControlLabel
              control={<Switch size="small" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label={<Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Active</Typography>}
            />
          </Box>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr 1fr' }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Frequency</InputLabel>
              <Select
                label="Frequency"
                value={frequency}
                onChange={(e) => {
                  const next = e.target.value as ReportFrequency;
                  setFrequency(next);
                  if (next === 'WEEKLY') setScheduleDay(0);
                  if (next === 'MONTHLY') setScheduleDay(1);
                }}
              >
                <MenuItem value="MANUAL">Manual Only</MenuItem>
                <MenuItem value="DAILY">Daily</MenuItem>
                <MenuItem value="WEEKLY">Weekly</MenuItem>
                <MenuItem value="MONTHLY">Monthly</MenuItem>
              </Select>
            </FormControl>

            {frequency === 'WEEKLY' ? (
              <FormControl size="small" fullWidth>
                <InputLabel>Day of Week</InputLabel>
                <Select
                  label="Day of Week"
                  value={scheduleDay}
                  onChange={(e) => setScheduleDay(Number(e.target.value))}
                >
                  {WEEKDAYS.map((w) => (
                    <MenuItem key={w.value} value={w.value}>
                      {w.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : frequency === 'MONTHLY' ? (
              <TextField
                label="Day of Month (1-28)"
                type="number"
                size="small"
                fullWidth
                slotProps={{ htmlInput: { min: 1, max: 28 } }}
                value={scheduleDay || 1}
                onChange={(e) => setScheduleDay(Math.min(28, Math.max(1, Number(e.target.value) || 1)))}
              />
            ) : (
              <Box />
            )}

            {frequency !== 'MANUAL' ? (
              <TextField
                label="Time (UTC HH:MM)"
                type="time"
                size="small"
                fullWidth
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
              />
            ) : (
              <Box />
            )}
          </Box>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1.5fr', mt: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Auto-Send Email To</InputLabel>
              <Select
                label="Auto-Send Email To"
                value={recipientType}
                onChange={(e) => setRecipientType(e.target.value as ReportRecipientType)}
              >
                <MenuItem value="NONE">Save in App Only (No Email)</MenuItem>
                <MenuItem value="USER">Specific Person</MenuItem>
                <MenuItem value="ROLE">Role</MenuItem>
              </Select>
            </FormControl>

            {recipientType === 'USER' ? (
              <FormControl size="small" fullWidth>
                <InputLabel>Select Person</InputLabel>
                <Select
                  label="Select Person"
                  value={recipientUserId}
                  onChange={(e) => setRecipientUserId(e.target.value)}
                >
                  {users
                    .filter((u) => u.is_active !== false)
                    .map((u) => {
                      const label = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
                      return (
                        <MenuItem key={u.id} value={u.id}>
                          {label} ({u.email})
                        </MenuItem>
                      );
                    })}
                </Select>
              </FormControl>
            ) : recipientType === 'ROLE' ? (
              <FormControl size="small" fullWidth>
                <InputLabel>Select Role</InputLabel>
                <Select
                  label="Select Role"
                  value={recipientRoleId}
                  onChange={(e) => setRecipientRoleId(e.target.value)}
                >
                  {roles
                    .filter((r) => r.is_active !== false)
                    .map((r) => (
                      <MenuItem key={r.id} value={r.id}>
                        {r.role_name}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            ) : (
              <Box />
            )}
          </Box>
        </Box>

        <ModalActions onCancel={onClose} submitLabel={editing ? 'Save Changes' : 'Create Report'} loading={saving} />
      </Box>
    </Modal>
  );
}
