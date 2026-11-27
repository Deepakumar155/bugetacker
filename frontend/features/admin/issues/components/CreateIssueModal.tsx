'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import Autocomplete from '@mui/material/Autocomplete';
import Checkbox from '@mui/material/Checkbox';
import Avatar from '@mui/material/Avatar';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import { useQueryClient } from '@tanstack/react-query';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { queryKeys } from '@/lib/query-keys';
import { uploadIssueAttachment } from '@/api/attachments.api';
import { formatFileSize, MAX_ATTACHMENT_BYTES } from './IssueAttachmentsPanel';
import { getInitials } from '@/lib/utils';
import { PERMISSIONS, userHasJobPermission } from '@/lib/permissions';
import { useCreateIssue } from '../hooks/useCreateIssue';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useIssueMetaOptions } from '../hooks/useIssueMetaOptions';
import { useTeams } from '@/features/admin/teams/hooks/useTeams';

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
  onClose: () => void;
  defaultProjectId?: string;
  defaultTitle?: string;
  defaultSteps?: string;
  defaultIsBug?: boolean;
}

export default function CreateIssueModal({ open, onClose, defaultProjectId, defaultTitle, defaultSteps, defaultIsBug }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const mutation = useCreateIssue();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: open },
  );
  const { data: teamsList = [] } = useTeams(undefined, { enabled: open });
  const projects = projectsData?.items ?? [];

  const [form, setForm] = useState({
    project_id: defaultProjectId || '',
    title: defaultTitle || '',
    issue_type_id: '',
    priority_id: '',
    severity_id: '',
    assignee_id: '',
    assignee_ids: [] as string[],
    team_ids: [] as string[],
    sprint_id: '',
    milestone_id: '',
    project_module_id: '',
    estimated_hours: '',
    environment: '',
    steps_to_reproduce: defaultSteps || '',
    expected_behavior: '',
    actual_behavior: '',
    description: '',
  });
  const [error, setError] = useState('');

  // Selected project info
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === form.project_id),
    [projects, form.project_id],
  );

  const { users, issueTypes, priorities, severities, sprints, milestones, modules } =
    useIssueMetaOptions(form.project_id || undefined);

  const assignmentOptions: AssignmentOption[] = useMemo(() => {
    const projectTeamIds = new Set((selectedProject?.teams ?? []).map((t) => t.team_id));
    const projectMemberIds = new Set<string>(selectedProject?.team_member_ids ?? []);
    if (selectedProject?.project_owner_id) projectMemberIds.add(selectedProject.project_owner_id);

    const scopedTeams = selectedProject
      ? teamsList.filter((t) => projectTeamIds.has(t.id))
      : teamsList;

    // Also include members of teams assigned to this project if available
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
        ? users.filter((u) => projectMemberIds.has(u.id))
        : users
    ).filter(
      (u) => !selectedTeamMemberIds.has(u.id) && userHasJobPermission(u, PERMISSIONS.issuesView),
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
  }, [selectedProject, teamsList, users, form.team_ids]);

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

  // Set default project when available
  useEffect(() => {
    if (!form.project_id && (defaultProjectId || projects[0]?.id)) {
      setForm((f) => ({ ...f, project_id: defaultProjectId || projects[0].id }));
    }
  }, [defaultProjectId, projects, form.project_id]);

  // Set default issue type & priority when options load
  useEffect(() => {
    if (issueTypes.length > 0 && !form.issue_type_id) {
      const preferred = defaultIsBug
        ? issueTypes.find((t) => t.code === 'BUG') ?? issueTypes[0]
        : issueTypes.find((t) => t.code !== 'BUG') ?? issueTypes[0];
      setForm((f) => ({ ...f, issue_type_id: preferred.id }));
    }
  }, [issueTypes, form.issue_type_id, defaultIsBug]);

  useEffect(() => {
    if (priorities.length > 0 && !form.priority_id) {
      const med = priorities.find((p) => p.code === 'MEDIUM') ?? priorities[0];
      setForm((f) => ({ ...f, priority_id: med.id }));
    }
  }, [priorities, form.priority_id]);

  useEffect(() => {
    if (severities.length > 0 && !form.severity_id) {
      const med = severities.find((s) => s.code === 'MEDIUM') ?? severities[0];
      setForm((f) => ({ ...f, severity_id: med.id }));
    }
  }, [severities, form.severity_id]);

  // Determine if chosen issue type is BUG
  const selectedType = issueTypes.find((t) => t.id === form.issue_type_id);
  const isBug = selectedType?.code === 'BUG' || selectedType?.display_name?.toLowerCase().includes('bug');

  // Methodology check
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

  const handleClose = () => {
    setForm({
      project_id: defaultProjectId || projects[0]?.id || '',
      title: '',
      issue_type_id: issueTypes[0]?.id || '',
      priority_id: priorities[0]?.id || '',
      severity_id: severities[0]?.id || '',
      assignee_id: '',
      assignee_ids: [],
      team_ids: [],
      sprint_id: '',
      milestone_id: '',
      project_module_id: '',
      estimated_hours: '',
      environment: '',
      steps_to_reproduce: '',
      expected_behavior: '',
      actual_behavior: '',
      description: '',
    });
    setError('');
    setPendingFiles([]);
    setUploadingFiles(false);
    mutation.reset();
    onClose();
  };

  const handleQueueFiles = (files: FileList | File[]) => {
    const valid: File[] = [];
    for (const file of Array.from(files)) {
      if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`"${file.name}" exceeds the 25 MB limit.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.project_id) {
      setError('Project is required');
      return;
    }
    if (!form.title.trim()) {
      setError('Title is required');
      return;
    }
    if (!form.issue_type_id) {
      setError('Issue type is required');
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

    const validModuleId = filteredModules.some((m) => m.id === form.project_module_id)
      ? form.project_module_id
      : undefined;

    setError('');
    mutation.mutate(
      {
        project_id: form.project_id,
        issue_category: isBug ? 'BUG' : 'ISSUE',
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        issue_type_id: form.issue_type_id,
        priority_id: form.priority_id,
        severity_id: isBug ? form.severity_id : (form.severity_id || undefined),
        steps_to_reproduce: isBug ? form.steps_to_reproduce.trim() : undefined,
        expected_behavior: isBug && form.expected_behavior.trim() ? form.expected_behavior.trim() : undefined,
        actual_behavior: isBug && form.actual_behavior.trim() ? form.actual_behavior.trim() : undefined,
        environment: form.environment.trim() || undefined,
        assignee_id: form.assignee_ids[0] || undefined,
        assignee_ids: form.assignee_ids,
        team_ids: form.team_ids,
        sprint_id: isAgile ? (form.sprint_id || undefined) : undefined,
        milestone_id: isWaterfall ? (form.milestone_id || undefined) : undefined,
        project_module_id: validModuleId,
        estimated_hours: form.estimated_hours ? Number(form.estimated_hours) : undefined,
      },
      {
        onSuccess: async (created: unknown) => {
          const createdId = (created as { id?: string } | null)?.id;
          if (createdId && pendingFiles.length > 0) {
            setUploadingFiles(true);
            let failedCount = 0;
            for (const file of pendingFiles) {
              try {
                await uploadIssueAttachment(createdId, file);
              } catch {
                failedCount += 1;
              }
            }
            setUploadingFiles(false);
            qc.invalidateQueries({ queryKey: queryKeys.attachments.all });
            if (failedCount > 0) {
              toast.info(
                `${isBug ? 'Bug' : 'Issue'} "${form.title}" created, but ${failedCount} attachment(s) failed to upload.`,
              );
            } else {
              toast.success(
                `${isBug ? 'Bug' : 'Issue'} "${form.title}" created with ${pendingFiles.length} attachment(s)`,
              );
            }
          } else {
            toast.success(`${isBug ? 'Bug' : 'Issue'} "${form.title}" created successfully`);
          }
          handleClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title={isBug ? 'Create New Bug / Defect' : 'Create New Issue / Task'} width={680}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.2, pt: 1 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        {/* Row 1: Project & Issue Type */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1.2fr 1fr' }}>
          <FormControl size="small" fullWidth required>
            <InputLabel>Project</InputLabel>
            <Select
              label="Project"
              value={form.project_id}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  project_id: e.target.value,
                  sprint_id: '',
                  milestone_id: '',
                  project_module_id: '',
                  assignee_id: '',
                  assignee_ids: [],
                  team_ids: [],
                }))
              }
            >
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name} ({p.key})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth required>
            <InputLabel>Issue Type</InputLabel>
            <Select
              label="Issue Type"
              value={form.issue_type_id}
              onChange={(e) => setForm((f) => ({ ...f, issue_type_id: e.target.value }))}
            >
              {issueTypes.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.display_name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {/* Row 2: Title */}
        <TextField
          label="Title *"
          fullWidth
          size="small"
          placeholder="Summary of the issue or bug..."
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
        />

        {/* Row 3: Priority & Severity (if bug) */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: isBug ? '1fr 1fr' : '1fr' }}>
          <FormControl size="small" fullWidth required>
            <InputLabel>Priority</InputLabel>
            <Select
              label="Priority"
              value={form.priority_id}
              onChange={(e) => setForm((f) => ({ ...f, priority_id: e.target.value }))}
            >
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
                {severities.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.display_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
        </Box>

        {/* Row 3.5: Unified Multi-Person & Team Assignment Box */}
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
              assignee_id: nextAssigneeIds[0] || '',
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
              placeholder={selectedAssignments.length === 0 ? 'Assign people and/or teams...' : 'Add more people or teams...'}
              helperText="Only assigned people/teams, the reporter, project owner, and admins can see or act on this issue. Leave empty to keep it visible only to reporter, project owner, and admins."
            />
          )}
        />

        {/* Row 4: Sprint / Milestone & Project Module */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          {isWaterfall ? (
            <FormControl size="small" fullWidth>
              <InputLabel>Milestone (Waterfall)</InputLabel>
              <Select
                label="Milestone (Waterfall)"
                value={form.milestone_id}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    milestone_id: e.target.value,
                    project_module_id: '',
                  }))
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
          ) : isAgile ? (
            <FormControl size="small" fullWidth>
              <InputLabel>Sprint (Agile)</InputLabel>
              <Select
                label="Sprint (Agile)"
                value={form.sprint_id}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    sprint_id: e.target.value,
                    project_module_id: '',
                  }))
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
          ) : (
            <FormControl size="small" fullWidth disabled>
              <InputLabel>Sprint / Milestone</InputLabel>
              <Select label="Sprint / Milestone" value="">
                <MenuItem value="">
                  <em>Select a project first</em>
                </MenuItem>
              </Select>
            </FormControl>
          )}

          <FormControl
            size="small"
            fullWidth
            disabled={(isAgile && !form.sprint_id) || (isWaterfall && !form.milestone_id)}
          >
            <InputLabel>Project Module</InputLabel>
            <Select
              label="Project Module"
              value={
                filteredModules.some((m) => m.id === form.project_module_id)
                  ? form.project_module_id
                  : ''
              }
              onChange={(e) => setForm((f) => ({ ...f, project_module_id: e.target.value }))}
            >
              <MenuItem value="">
                <em>
                  {isAgile && !form.sprint_id
                    ? 'Select a sprint first'
                    : isWaterfall && !form.milestone_id
                      ? 'Select a milestone first'
                      : filteredModules.length === 0 && (isAgile || isWaterfall)
                        ? `No modules in this ${isAgile ? 'sprint' : 'milestone'}`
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

        {/* Bug Specific Fields */}
        {isBug && (
          <Box sx={{ display: 'grid', gap: 2, bgcolor: 'action.hover', p: 2, borderRadius: 1.5, border: '1px dashed', borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'error.main' }}>
                Defect Information (Mandatory for Bugs)
              </Typography>
              <Chip label="Bug Specifics" size="small" color="error" variant="outlined" />
            </Box>

            <TextField
              label="Steps to Reproduce *"
              fullWidth
              size="small"
              multiline
              minRows={3}
              placeholder="1. Go to page...&#10;2. Click on button...&#10;3. See error..."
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
                placeholder="What should happen..."
                value={form.expected_behavior}
                onChange={(e) => setForm((f) => ({ ...f, expected_behavior: e.target.value }))}
              />
              <TextField
                label="Actual Behavior"
                fullWidth
                size="small"
                multiline
                minRows={2}
                placeholder="What actually happens..."
                value={form.actual_behavior}
                onChange={(e) => setForm((f) => ({ ...f, actual_behavior: e.target.value }))}
              />
            </Box>
          </Box>
        )}

        {/* Row 5: Environment & Estimated Hours */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1.2fr 1fr' }}>
          <TextField
            label="Environment"
            fullWidth
            size="small"
            placeholder="e.g. Chrome / Windows 11 / Staging"
            value={form.environment}
            onChange={(e) => setForm((f) => ({ ...f, environment: e.target.value }))}
          />
          <TextField
            label="Estimated Hours"
            type="number"
            fullWidth
            size="small"
            placeholder="e.g. 4.5"
            value={form.estimated_hours}
            onChange={(e) => setForm((f) => ({ ...f, estimated_hours: e.target.value }))}
          />
        </Box>

        {/* Description */}
        <TextField
          label="Description"
          fullWidth
          size="small"
          multiline
          minRows={2}
          placeholder="Additional notes or context..."
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />

        {/* Attachments */}
        <Box sx={{ display: 'grid', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: 'text.secondary' }}>
              Attachments (Optional)
            </Typography>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) {
                  handleQueueFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <Button
              type="button"
              size="small"
              variant="outlined"
              startIcon={<AttachFileIcon sx={{ fontSize: 15 }} />}
              onClick={() => fileInputRef.current?.click()}
              sx={{ textTransform: 'none', fontSize: 12 }}
            >
              Attach Files
            </Button>
          </Box>
          {pendingFiles.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
              {pendingFiles.map((file, idx) => (
                <Chip
                  key={`${file.name}-${idx}`}
                  size="small"
                  icon={<AttachFileIcon sx={{ fontSize: 14 }} />}
                  label={`${file.name} (${formatFileSize(file.size)})`}
                  onDelete={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                />
              ))}
            </Box>
          )}
        </Box>

        <ModalActions
          onCancel={handleClose}
          submitLabel={isBug ? 'Create Bug' : 'Create Issue'}
          loading={mutation.isPending || uploadingFiles}
        />
      </Box>
    </Modal>
  );
}
