'use client';

import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { getInitials } from '@/lib/utils';
import { PERMISSIONS, userHasJobPermission } from '@/lib/permissions';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useTeams } from '@/features/admin/teams/hooks/useTeams';
import { useIssueMetaOptions } from '../hooks/useIssueMetaOptions';
import { useUpdateIssue } from '../hooks/useIssueMutations';
import type { Issue } from '../types/issues.types';

interface AssignmentOption {
  key: string;
  id: string;
  type: 'team' | 'user';
  group: 'Teams' | 'People';
  label: string;
  subtitle?: string;
}

interface Props {
  open: boolean;
  issue: Issue | null;
  onClose: () => void;
}

export default function EditIssueModal({ open, issue, onClose }: Props) {
  const toast = useToast();
  const updateMutation = useUpdateIssue(issue?.id ?? '');
  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: open },
  );
  const { data: teamsList = [] } = useTeams(undefined, { enabled: open });
  const projects = projectsData?.items ?? [];

  const { users, priorities, severities, sprints, milestones, modules } =
    useIssueMetaOptions(issue?.project_id || undefined);

  const [form, setForm] = useState({
    title: '',
    priority_id: '',
    severity_id: '',
    assignee_ids: [] as string[],
    team_ids: [] as string[],
    sprint_id: '',
    milestone_id: '',
    project_module_id: '',
    environment: '',
    estimated_hours: '',
    regression_flag: false,
    steps_to_reproduce: '',
    expected_behavior: '',
    actual_behavior: '',
    description: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !issue) return;
    const initialAssigneeIds = issue.assignees?.length
      ? issue.assignees.map((a) => a.id)
      : issue.assignee_id
      ? [issue.assignee_id]
      : [];
    const initialTeamIds = issue.teams?.map((t) => t.id) ?? [];

    setForm({
      title: issue.title ?? '',
      priority_id: issue.priority_id ?? '',
      severity_id: issue.severity_id ?? '',
      assignee_ids: initialAssigneeIds,
      team_ids: initialTeamIds,
      sprint_id: issue.sprint_id ?? '',
      milestone_id: issue.milestone_id ?? '',
      project_module_id: issue.project_module_id ?? '',
      environment: issue.environment ?? '',
      estimated_hours:
        issue.estimated_hours !== undefined && issue.estimated_hours !== null
          ? String(issue.estimated_hours)
          : '',
      regression_flag: Boolean(issue.regression_flag),
      steps_to_reproduce: issue.steps_to_reproduce ?? '',
      expected_behavior: issue.expected_behavior ?? '',
      actual_behavior: issue.actual_behavior ?? '',
      description: issue.description ?? '',
    });
    setError('');
  }, [open, issue]);

  const isBug = issue?.category === 'BUG' || issue?.issue_category === 'BUG';

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === issue?.project_id),
    [projects, issue?.project_id],
  );

  const methodologyLower = (selectedProject?.methodology_name ?? '').toLowerCase();
  const isWaterfall =
    methodologyLower.includes('waterfall') ||
    methodologyLower.includes('milestone') ||
    methodologyLower.includes('phase');
  const isAgile = Boolean(selectedProject) && !isWaterfall;

  const filteredModules = useMemo(() => {
    if (isAgile) {
      return form.sprint_id ? modules.filter((m) => m.sprint_id === form.sprint_id) : [];
    }
    if (isWaterfall) {
      return form.milestone_id ? modules.filter((m) => m.milestone_id === form.milestone_id) : [];
    }
    return modules;
  }, [isAgile, isWaterfall, form.sprint_id, form.milestone_id, modules]);

  const assignmentOptions: AssignmentOption[] = useMemo(() => {
    const projectTeamIds = new Set((selectedProject?.teams ?? []).map((t) => t.team_id));
    const projectMemberIds = new Set<string>(selectedProject?.team_member_ids ?? []);
    if (selectedProject?.project_owner_id) projectMemberIds.add(selectedProject.project_owner_id);

    const scopedTeams = selectedProject
      ? teamsList.filter((t) => projectTeamIds.has(t.id) || form.team_ids.includes(t.id))
      : teamsList;

    scopedTeams.forEach((t: any) => {
      (t.members ?? []).forEach((m: any) => {
        if (m?.user_id) projectMemberIds.add(m.user_id);
        if (m?.id) projectMemberIds.add(m.id);
      });
    });

    const selectedTeamSet = new Set(form.team_ids);
    const selectedTeamMemberIds = new Set<string>();
    scopedTeams.forEach((t: any) => {
      if (!selectedTeamSet.has(t.id)) return;
      (t.members ?? []).forEach((m: any) => {
        if (m?.user_id) selectedTeamMemberIds.add(m.user_id);
        if (m?.id) selectedTeamMemberIds.add(m.id);
      });
    });

    const scopedUsers = (
      selectedProject
        ? users.filter((u) => projectMemberIds.has(u.id) || form.assignee_ids.includes(u.id))
        : users
    ).filter(
      (u) =>
        !selectedTeamMemberIds.has(u.id) &&
        (userHasJobPermission(u, PERMISSIONS.issuesView) || form.assignee_ids.includes(u.id)),
    );

    const teamOpts: AssignmentOption[] = scopedTeams.map((t) => {
      const count = t.members_count ?? 0;
      return {
        key: `team:${t.id}`,
        id: t.id,
        type: 'team',
        group: 'Teams',
        label: t.name,
        subtitle: `${count} member${count === 1 ? '' : 's'}`,
      };
    });
    const userOpts: AssignmentOption[] = scopedUsers.map((u) => ({
      key: `user:${u.id}`,
      id: u.id,
      type: 'user',
      group: 'People',
      label: u.name,
      subtitle: u.email,
    }));
    return [...teamOpts, ...userOpts];
  }, [selectedProject, teamsList, users, form.team_ids, form.assignee_ids]);

  const selectedAssignments: AssignmentOption[] = useMemo(() => {
    const teamMap = new Map(assignmentOptions.filter((o) => o.type === 'team').map((o) => [o.id, o]));
    const userMap = new Map(assignmentOptions.filter((o) => o.type === 'user').map((o) => [o.id, o]));
    const selectedTeams = form.team_ids
      .map((id) => teamMap.get(id))
      .filter((opt): opt is AssignmentOption => Boolean(opt));
    const selectedUsers = form.assignee_ids
      .map((id) => userMap.get(id))
      .filter((opt): opt is AssignmentOption => Boolean(opt));
    return [...selectedTeams, ...selectedUsers];
  }, [assignmentOptions, form.team_ids, form.assignee_ids]);

  const handleClose = () => {
    setError('');
    updateMutation.reset();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue) return;

    if (!form.title.trim()) {
      setError('Title is required');
      return;
    }
    if (!form.priority_id) {
      setError('Priority is required');
      return;
    }
    if (isBug) {
      if (!form.severity_id) {
        setError('Severity is required for bugs');
        return;
      }
      if (!form.steps_to_reproduce.trim()) {
        setError('Steps to reproduce is required for bugs');
        return;
      }
    }
    if (form.estimated_hours.trim() && (Number.isNaN(Number(form.estimated_hours)) || Number(form.estimated_hours) < 0)) {
      setError('Estimated hours must be a non-negative number');
      return;
    }

    const validModuleId = filteredModules.some((m) => m.id === form.project_module_id)
      ? form.project_module_id
      : null;

    setError('');
    updateMutation.mutate(
      {
        title: form.title.trim(),
        priority_id: form.priority_id,
        severity_id: isBug ? form.severity_id : (form.severity_id || null),
        assignee_id: form.assignee_ids[0] ?? null,
        assignee_ids: form.assignee_ids,
        team_ids: form.team_ids,
        sprint_id: isAgile ? (form.sprint_id || null) : null,
        milestone_id: isWaterfall ? (form.milestone_id || null) : null,
        project_module_id: validModuleId,
        estimated_hours: form.estimated_hours.trim() ? Number(form.estimated_hours) : null,
        environment: form.environment.trim() || null,
        regression_flag: form.regression_flag,
        steps_to_reproduce: isBug
          ? form.steps_to_reproduce.trim()
          : (form.steps_to_reproduce.trim() || null),
        expected_behavior: form.expected_behavior.trim() || null,
        actual_behavior: form.actual_behavior.trim() || null,
        description: form.description.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success(`${issue.issue_key || (isBug ? 'Bug' : 'Issue')} updated`);
          handleClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  const hasCurrentPriority = priorities.some((p) => p.id === form.priority_id);
  const hasCurrentSeverity = severities.some((s) => s.id === form.severity_id);

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Edit ${issue?.issue_key || (isBug ? 'Bug' : 'Issue')}`}
      subtitle={issue?.project_name || selectedProject?.name}
      width={680}
    >
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.2, pt: 1 }}>
        {(error || updateMutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(updateMutation.error)}</Alert>
        )}

        <TextField
          label="Title *"
          fullWidth
          size="small"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
        />

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: isBug ? '1fr 1fr' : '1fr' }}>
          <FormControl size="small" fullWidth required>
            <InputLabel>Priority</InputLabel>
            <Select
              label="Priority"
              value={form.priority_id}
              onChange={(e) => setForm((f) => ({ ...f, priority_id: e.target.value }))}
            >
              {form.priority_id && !hasCurrentPriority && (
                <MenuItem value={form.priority_id}>
                  {issue?.priority_name || 'Current Priority'}
                </MenuItem>
              )}
              {priorities.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.display_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {isBug && (
            <FormControl size="small" fullWidth required>
              <InputLabel>Severity</InputLabel>
              <Select
                label="Severity"
                value={form.severity_id}
                onChange={(e) => setForm((f) => ({ ...f, severity_id: e.target.value }))}
              >
                {form.severity_id && !hasCurrentSeverity && (
                  <MenuItem value={form.severity_id}>
                    {issue?.severity_name || 'Current Severity'}
                  </MenuItem>
                )}
                {severities.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.display_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
        </Box>

        <Autocomplete<AssignmentOption, true>
          multiple
          disableCloseOnSelect
          size="small"
          options={assignmentOptions}
          value={selectedAssignments}
          groupBy={(opt) => opt.group}
          getOptionLabel={(opt) => opt?.label ?? ''}
          isOptionEqualToValue={(opt, val) => opt.key === val.key}
          filterOptions={(opts, state) => {
            const q = state.inputValue.trim().toLowerCase();
            if (!q) return opts;
            return opts.filter(
              (o) =>
                o.label.toLowerCase().includes(q) ||
                (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
                o.group.toLowerCase().includes(q),
            );
          }}
          onChange={(_, newValues) => {
            const nextTeamIds = newValues.filter((v) => v.type === 'team').map((v) => v.id);
            const nextTeamSet = new Set(nextTeamIds);
            const coveredMemberIds = new Set<string>();
            teamsList.forEach((t: any) => {
              if (!nextTeamSet.has(t.id)) return;
              (t.members ?? []).forEach((m: any) => {
                if (m?.user_id) coveredMemberIds.add(m.user_id);
                if (m?.id) coveredMemberIds.add(m.id);
              });
            });
            const nextAssigneeIds = newValues
              .filter((v) => v.type === 'user' && !coveredMemberIds.has(v.id))
              .map((v) => v.id);
            setForm((f) => ({
              ...f,
              team_ids: nextTeamIds,
              assignee_ids: nextAssigneeIds,
            }));
          }}
          renderValue={(selected, getItemProps) =>
            selected.map((option, index) => {
              const { key, ...itemProps } = getItemProps({ index });
              return option.type === 'team' ? (
                <Chip
                  key={key}
                  {...itemProps}
                  icon={<GroupsOutlinedIcon sx={{ fontSize: '15px !important' }} />}
                  label={option.label}
                  color="primary"
                  variant="outlined"
                  size="small"
                  sx={{ height: 24, fontSize: 11.5, fontWeight: 600 }}
                />
              ) : (
                <Chip
                  key={key}
                  {...itemProps}
                  avatar={
                    <Avatar sx={{ width: 18, height: 18, fontSize: 10 }}>
                      {getInitials(option.label)}
                    </Avatar>
                  }
                  label={option.label}
                  size="small"
                  sx={{ height: 24, fontSize: 11.5 }}
                />
              );
            })
          }
          renderOption={(props, option, { selected }) => {
            const { key, ...optionProps } = props;
            return (
              <Box component="li" key={key} {...optionProps} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Checkbox size="small" checked={selected} sx={{ p: 0.25 }} />
                {option.type === 'team' ? (
                  <Avatar sx={{ width: 26, height: 26, bgcolor: 'primary.main' }}>
                    <GroupsOutlinedIcon sx={{ fontSize: 15 }} />
                  </Avatar>
                ) : (
                  <Avatar sx={{ width: 26, height: 26, fontSize: 11, bgcolor: 'secondary.main' }}>
                    {getInitials(option.label)}
                  </Avatar>
                )}
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.25 }}>
                    {option.label}
                  </Typography>
                  {option.subtitle && (
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {option.subtitle}
                    </Typography>
                  )}
                </Box>
              </Box>
            );
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Assigned To"
              placeholder={selectedAssignments.length === 0 ? 'Assign developers and/or teams...' : 'Add more people or teams...'}
              helperText="Only assigned people/teams, the reporter, project owner, and admins can see or act on this issue."
            />
          )}
        />

        {(isAgile || isWaterfall) && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
            {isWaterfall ? (
              <FormControl size="small" fullWidth>
                <InputLabel shrink>Milestone (Waterfall)</InputLabel>
                <Select
                  displayEmpty
                  notched
                  label="Milestone (Waterfall)"
                  value={milestones.some((m) => m.id === form.milestone_id) ? form.milestone_id : ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, milestone_id: e.target.value, project_module_id: '' }))
                  }
                >
                  <MenuItem value="">
                    <em>No Milestone</em>
                  </MenuItem>
                  {milestones.map((m) => (
                    <MenuItem key={m.id} value={m.id}>
                      {m.milestone_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : (
              <FormControl size="small" fullWidth>
                <InputLabel shrink>Sprint (Agile)</InputLabel>
                <Select
                  displayEmpty
                  notched
                  label="Sprint (Agile)"
                  value={sprints.some((s) => s.id === form.sprint_id) ? form.sprint_id : ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, sprint_id: e.target.value, project_module_id: '' }))
                  }
                >
                  <MenuItem value="">
                    <em>No Sprint (Backlog)</em>
                  </MenuItem>
                  {sprints.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.sprint_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControl
              size="small"
              fullWidth
              disabled={(isAgile && !form.sprint_id) || (isWaterfall && !form.milestone_id)}
            >
              <InputLabel shrink>Project Module</InputLabel>
              <Select
                displayEmpty
                notched
                label="Project Module"
                value={filteredModules.some((m) => m.id === form.project_module_id) ? form.project_module_id : ''}
                onChange={(e) => setForm((f) => ({ ...f, project_module_id: e.target.value }))}
              >
                <MenuItem value="">
                  <em>
                    {isAgile && !form.sprint_id
                      ? 'Select a sprint first'
                      : isWaterfall && !form.milestone_id
                        ? 'Select a milestone first'
                        : 'No Module'}
                  </em>
                </MenuItem>
                {filteredModules.map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {m.module_name} {m.module_code ? `(${m.module_code})` : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        )}

        {isBug && (
          <Box sx={{ display: 'grid', gap: 2, bgcolor: 'action.hover', p: 2, borderRadius: 1.5, border: '1px dashed', borderColor: 'divider' }}>
            <TextField
              label="Steps to Reproduce *"
              fullWidth
              size="small"
              multiline
              minRows={3}
              value={form.steps_to_reproduce}
              onChange={(e) => setForm((f) => ({ ...f, steps_to_reproduce: e.target.value }))}
            />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
              <TextField
                label="Expected Behavior"
                fullWidth
                size="small"
                multiline
                minRows={2}
                value={form.expected_behavior}
                onChange={(e) => setForm((f) => ({ ...f, expected_behavior: e.target.value }))}
              />
              <TextField
                label="Actual Behavior"
                fullWidth
                size="small"
                multiline
                minRows={2}
                value={form.actual_behavior}
                onChange={(e) => setForm((f) => ({ ...f, actual_behavior: e.target.value }))}
              />
            </Box>
          </Box>
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1.2fr 1fr' }}>
          <TextField
            label="Environment"
            fullWidth
            size="small"
            placeholder="e.g. Chrome 130 / Staging"
            value={form.environment}
            onChange={(e) => setForm((f) => ({ ...f, environment: e.target.value }))}
          />
          <TextField
            label="Estimated Hours"
            type="number"
            fullWidth
            size="small"
            value={form.estimated_hours}
            onChange={(e) => setForm((f) => ({ ...f, estimated_hours: e.target.value }))}
          />
        </Box>

        <TextField
          label="Description"
          fullWidth
          size="small"
          multiline
          minRows={2}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />

        {isBug && (
          <FormControlLabel
            control={
              <Switch
                checked={form.regression_flag}
                onChange={(e) => setForm((f) => ({ ...f, regression_flag: e.target.checked }))}
                slotProps={{ input: { 'aria-label': 'Regression bug' } }}
              />
            }
            label={
              <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                Mark as Regression Bug
              </Typography>
            }
          />
        )}

        <ModalActions onCancel={handleClose} submitLabel="Save Changes" loading={updateMutation.isPending} />
      </Box>
    </Modal>
  );
}
