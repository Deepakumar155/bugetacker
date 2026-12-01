'use client';

import { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckIcon from '@mui/icons-material/Check';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import HistoryIcon from '@mui/icons-material/History';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import ReplayIcon from '@mui/icons-material/Replay';
import SendIcon from '@mui/icons-material/Send';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useIssueTimeLogs } from '@/features/admin/timesheet/hooks/useTimeLogs';
import LogTimeModal from '@/features/admin/timesheet/components/LogTimeModal';
import { getInitials } from '@/lib/utils';
import {
  useIssueApprovals,
  useIssueComments,
  useIssueDetail,
  useIssueHistory,
  useIssueValidTransitions,
  useIssueWorkflow,
} from '../hooks/useIssueDetail';
import {
  useAddIssueComment,
  useDeleteIssueComment,
  useUpdateIssueComment,
} from '../hooks/useAddIssueComment';
import {
  useDeleteIssue,
  useRequestTransitionApproval,
  useTransitionIssue,
} from '../hooks/useIssueMutations';
import {
  useCancelApprovalBatch,
  useDecideWorkflowApproval,
} from '@/features/admin/approvals/hooks/useApprovals';
import EditIssueModal from './EditIssueModal';
import IssueAttachmentsPanel from './IssueAttachmentsPanel';
import IssueStatusBadge from './IssueStatusBadge';
import PriorityBadge from './PriorityBadge';
import { useIssueAttachments } from '../hooks/useIssueAttachments';
import type { Issue, WorkflowTransitionItem } from '../types/issues.types';
import type { WorkflowApprovalItem } from '@/features/admin/approvals/types/approvals.types';

interface Props {
  issue: Issue | null;
  projectName?: string;
  open: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

const HISTORY_FIELD_LABELS: Record<string, string> = {
  status: 'Status',
  current_state_id: 'Status',
  priority_id: 'Priority',
  severity_id: 'Severity',
  assignee: 'Assignee',
  title: 'Title',
  description: 'Description',
  environment: 'Environment',
  steps_to_reproduce: 'Steps to Reproduce',
  is_deleted: 'Deleted',
};

function formatFieldLabel(key: string): string {
  if (HISTORY_FIELD_LABELS[key]) return HISTORY_FIELD_LABELS[key];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function isIssueResolved(issue: Issue | null | undefined): boolean {
  if (!issue) return false;
  const cat = (issue.status_category ?? '').toUpperCase();
  const name = (issue.status_name ?? '').toUpperCase();
  return (
    cat === 'RESOLVED' ||
    cat === 'CLOSED' ||
    name === 'VERIFIED' ||
    name === 'RESOLVED' ||
    name === 'CLOSED'
  );
}

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

export default function IssueDetailDrawer({ issue, projectName, open, onClose, onDeleted }: Props) {
  const { canAny, user: currentUser, isAdmin } = useTenantPermissions();
  const canTransition = canAny(PERMISSIONS.issuesTransition);
  const canUpdate = canAny(PERMISSIONS.issuesUpdate);
  const canDelete = canAny(PERMISSIONS.issuesDelete);
  const canComment = canAny(PERMISSIONS.issuesComment);
  const canLogTime = canAny(PERMISSIONS.timesheetsWrite);

  const [tab, setTab] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [isInternalComment, setIsInternalComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [transitionNote, setTransitionNote] = useState('');
  const [pendingTransition, setPendingTransition] = useState<WorkflowTransitionItem | null>(null);
  const [transitionHours, setTransitionHours] = useState('');
  const [transitionActivityType, setTransitionActivityType] = useState('Bug Fixing');
  const [transitionSpentDate, setTransitionSpentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [requiredFieldValues, setRequiredFieldValues] = useState<Record<string, string>>({});
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [logTimeOpen, setLogTimeOpen] = useState(false);
  const [rejectApprovalTarget, setRejectApprovalTarget] = useState<WorkflowApprovalItem | null>(null);
  const [rejectApprovalNotes, setRejectApprovalNotes] = useState('');
  const toast = useToast();

  useEffect(() => {
    setTab(0);
    setCommentText('');
    setIsInternalComment(false);
    setEditingCommentId(null);
    setEditingCommentBody('');
    setTransitionNote('');
    setPendingTransition(null);
    setRequiredFieldValues({});
    setEditOpen(false);
    setConfirmDeleteOpen(false);
    setRejectApprovalTarget(null);
    setRejectApprovalNotes('');
  }, [issue?.id]);

  const activeIssueId = open && issue?.id ? issue.id : null;
  const { data: detail } = useIssueDetail(activeIssueId);
  const displayIssue = detail ?? issue;

  const { data: workflow } = useIssueWorkflow(
    open ? (displayIssue?.workflow_id ?? null) : null,
  );
  const { data: validTransitions = [], isLoading: loadingTransitions } = useIssueValidTransitions(
    activeIssueId,
    displayIssue?.current_state_id ?? null,
  );
  const { data: issueApprovals = [] } = useIssueApprovals(activeIssueId);

  const { data: comments = [], isLoading: loadingComments } = useIssueComments(activeIssueId);
  const { data: history = [], isLoading: loadingHistory } = useIssueHistory(activeIssueId);
  const { data: timeLogs = [], isLoading: loadingTimeLogs } = useIssueTimeLogs(activeIssueId);
  const { data: attachmentsData } = useIssueAttachments(activeIssueId ?? undefined);
  const attachmentsCount = attachmentsData?.total ?? attachmentsData?.items?.length ?? 0;

  const addComment = useAddIssueComment(issue?.id ?? '');
  const updateComment = useUpdateIssueComment(issue?.id ?? '');
  const deleteComment = useDeleteIssueComment(issue?.id ?? '');
  const transitionMutation = useTransitionIssue(
    displayIssue?.id ?? '',
    displayIssue?.workflow_id,
  );
  const requestApprovalMutation = useRequestTransitionApproval(displayIssue?.id ?? '');
  const decideApprovalMutation = useDecideWorkflowApproval();
  const cancelBatchMutation = useCancelApprovalBatch();
  const deleteIssueMutation = useDeleteIssue();

  const sortedStates = useMemo(
    () => [...(workflow?.states ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [workflow?.states],
  );
  const currentStateIndex = sortedStates.findIndex((s) => s.id === displayIssue?.current_state_id);
  const currentStateObj = currentStateIndex >= 0 ? sortedStates[currentStateIndex] : undefined;

  const pendingBatchRows = useMemo(() => {
    const pendingItems = issueApprovals.filter((a) => a.approval_status === 'PENDING');
    if (pendingItems.length === 0) return [];
    const latestPending = [...pendingItems].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )[0];
    return issueApprovals
      .filter((a) => a.approval_batch_id === latestPending.approval_batch_id)
      .sort((a, b) => a.step_order - b.step_order);
  }, [issueApprovals]);

  const executeRequestApproval = (trans: WorkflowTransitionItem) => {
    if (!displayIssue?.id) return;
    requestApprovalMutation.mutate(
      {
        transition_id: trans.id,
        comment: transitionNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          setTransitionNote('');
          setPendingTransition(null);
          setRequiredFieldValues({});
          toast.success(`Approval requested for ${trans.name}`);
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleTransitionClick = (trans: WorkflowTransitionItem) => {
    if (trans.requires_approval) {
      if (trans.has_pending_approval) {
        toast.info(`Approval already pending for ${trans.name}`);
        return;
      }
      executeRequestApproval(trans);
      return;
    }
    if ((trans.required_fields && trans.required_fields.length > 0) || trans.requires_time_log) {
      const defaults: Record<string, string> = {};
      for (const field of trans.required_fields ?? []) {
        const currentVal = (displayIssue as unknown as Record<string, unknown>)?.[field];
        defaults[field] = currentVal ? String(currentVal) : '';
      }
      setRequiredFieldValues(defaults);
      setTransitionHours('');
      setTransitionActivityType('Bug Fixing');
      setTransitionSpentDate(new Date().toISOString().slice(0, 10));
      setPendingTransition(trans);
      return;
    }
    executeTransition(trans);
  };

  const handleApproveStep = (approval: WorkflowApprovalItem) => {
    decideApprovalMutation.mutate(
      { approvalId: approval.id, decision: 'APPROVED' },
      {
        onSuccess: (res) => {
          const allApproved = Boolean((res as { all_steps_approved?: boolean } | null | undefined)?.all_steps_approved);
          toast.success(
            allApproved
              ? 'Final approval complete — status updated'
              : `Step ${approval.step_order} approved`,
          );
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleConfirmRejectApproval = () => {
    if (!rejectApprovalTarget) return;
    decideApprovalMutation.mutate(
      {
        approvalId: rejectApprovalTarget.id,
        decision: 'REJECTED',
        decision_notes: rejectApprovalNotes.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Step ${rejectApprovalTarget.step_order} rejected`);
          setRejectApprovalTarget(null);
          setRejectApprovalNotes('');
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleCancelApproval = (batchId: string) => {
    cancelBatchMutation.mutate(batchId, {
      onSuccess: () => toast.success('Approval request cancelled'),
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  const executeTransition = (
    trans: WorkflowTransitionItem,
    extraFields?: Record<string, unknown>,
    timeLogPayload?: { hours: number; activity_type: string; spent_date?: string; description?: string },
  ) => {
    if (!displayIssue?.id) return;
    transitionMutation.mutate(
      {
        transition_id: trans.id,
        required_field_values: extraFields,
        comment: transitionNote.trim() || undefined,
        time_log: timeLogPayload,
      },
      {
        onSuccess: (updated) => {
          setTransitionNote('');
          setPendingTransition(null);
          setRequiredFieldValues({});
          setTransitionHours('');
          toast.success(`Moved to ${updated.status_name || 'next stage'}`);
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleConfirmRequiredTransition = () => {
    if (!pendingTransition) return;
    for (const field of pendingTransition.required_fields ?? []) {
      if (!(requiredFieldValues[field] ?? '').trim()) {
        toast.error(`Please provide a value for ${formatFieldLabel(field)}`);
        return;
      }
    }
    let timeLogPayload: { hours: number; activity_type: string; spent_date?: string; description?: string } | undefined;
    if (pendingTransition.requires_time_log && transitionHours.trim() !== '') {
      const parsed = Number(transitionHours);
      if (Number.isNaN(parsed) || parsed <= 0 || parsed > 24) {
        toast.error('Please enter valid hours worked (between 0.01 and 24)');
        return;
      }
      timeLogPayload = {
        hours: parsed,
        activity_type: transitionActivityType || 'Bug Fixing',
        spent_date: transitionSpentDate || undefined,
        description: transitionNote.trim() || undefined,
      };
    }
    executeTransition(pendingTransition, requiredFieldValues, timeLogPayload);
  };

  const handleSendComment = () => {
    if (!commentText.trim()) return;
    addComment.mutate(
      { comment_body: commentText.trim(), is_internal: isInternalComment },
      {
        onSuccess: () => {
          setCommentText('');
          setIsInternalComment(false);
          toast.success('Comment added');
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleSaveEditedComment = (commentId: string) => {
    if (!editingCommentBody.trim()) return;
    updateComment.mutate(
      { commentId, comment_body: editingCommentBody.trim() },
      {
        onSuccess: () => {
          setEditingCommentId(null);
          setEditingCommentBody('');
          toast.success('Comment updated');
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const handleDeleteComment = (commentId: string) => {
    deleteComment.mutate(commentId, {
      onSuccess: () => toast.success('Comment deleted'),
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  const handleDeleteIssue = () => {
    if (!displayIssue?.id) return;
    deleteIssueMutation.mutate(displayIssue.id, {
      onSuccess: () => {
        setConfirmDeleteOpen(false);
        toast.success(`${displayIssue.issue_key || displayIssue.title} deleted`);
        onDeleted?.();
        onClose();
      },
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  const resolvedProjectName = displayIssue?.project_name || projectName;
  const resolved = isIssueResolved(displayIssue);
  const isClosed = Boolean(
    displayIssue &&
      ((displayIssue.status_category ?? '').toUpperCase() === 'CLOSED' ||
        (displayIssue.status_name ?? '').toUpperCase() === 'CLOSED'),
  );

  return (
    <>
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 680 }, bgcolor: 'background.default' } } }}
      >
        {/* Header */}
        <Box sx={{ px: 3, py: 2, display: 'flex', alignItems: 'flex-start', gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontSize: 12, fontWeight: 700 }}>
                {displayIssue?.issue_key ?? displayIssue?.issue_number ?? displayIssue?.category ?? 'Issue'}
              </Typography>
              {resolvedProjectName && (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  • {resolvedProjectName}
                </Typography>
              )}
            </Box>
            <Typography sx={{ fontWeight: 600, fontSize: 16.5, mt: 0.25 }}>
              {displayIssue?.title ?? '—'}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              <IssueStatusBadge statusName={displayIssue?.status_name} statusColor={displayIssue?.status_color} />
              <PriorityBadge
                priority={displayIssue?.priority_name || displayIssue?.priority}
                colorHex={displayIssue?.priority_color}
              />
              {displayIssue?.severity_name && (
                <Chip
                  label={`Severity: ${displayIssue.severity_name}`}
                  size="small"
                  variant="outlined"
                  sx={{
                    height: 22,
                    fontSize: 11,
                    fontWeight: 600,
                    color: displayIssue.severity_color || 'text.secondary',
                    borderColor: displayIssue.severity_color ? `${displayIssue.severity_color}66` : 'divider',
                  }}
                />
              )}
              {displayIssue?.regression_flag && (
                <Chip label="Regression" size="small" color="warning" variant="outlined" sx={{ height: 22, fontSize: 11, fontWeight: 600 }} />
              )}
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            {canUpdate && displayIssue && !isClosed && (
              <Button
                size="small"
                variant="outlined"
                startIcon={<EditOutlinedIcon fontSize="small" />}
                onClick={() => setEditOpen(true)}
                sx={{ textTransform: 'none', fontSize: 12.5, py: 0.5, px: 1.5 }}
              >
                Edit
              </Button>
            )}
            {canDelete && displayIssue && (
              <Tooltip title="Delete issue">
                <IconButton
                  aria-label="Delete issue"
                  onClick={() => setConfirmDeleteOpen(true)}
                  size="small"
                  color="error"
                >
                  <DeleteOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <IconButton aria-label="Close drawer" onClick={onClose} size="small">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>

        {/* Bug-Fixing Lifecycle Stepper & Workflow Transitions */}
        {displayIssue && (
          <Box
            sx={{
              px: 3,
              py: 1.75,
              bgcolor: 'action.hover',
              borderBottom: '1px solid',
              borderColor: 'divider',
              display: 'grid',
              gap: 1.25,
            }}
          >
            {isClosed && (
              <Alert severity="info" sx={{ py: 0.5 }}>
                This item is Closed (read-only). Reopen it within the grace period to edit details or log time.
              </Alert>
            )}
            {/* Visual Workflow Stepper */}
            {sortedStates.length > 0 && (
              <Box>
                <Typography
                  sx={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.6,
                    color: 'text.secondary',
                    mb: 0.75,
                  }}
                >
                  {workflow?.name || 'Lifecycle Stages'}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  {sortedStates.map((s, idx) => {
                    const isCurrent = s.id === displayIssue.current_state_id;
                    const isDone =
                      (currentStateIndex >= 0 && idx < currentStateIndex) ||
                      (isCurrent && s.state_category === 'CLOSED');
                    return (
                      <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            px: 1,
                            py: 0.35,
                            borderRadius: '999px',
                            fontSize: 11,
                            fontWeight: isCurrent ? 700 : 500,
                            border: '1px solid',
                            borderColor: isCurrent
                              ? s.color_hex || 'primary.main'
                              : isDone
                              ? 'success.main'
                              : 'divider',
                            bgcolor: isCurrent
                              ? `${s.color_hex || '#3b82f6'}22`
                              : isDone
                              ? 'rgba(34, 197, 94, 0.08)'
                              : 'background.paper',
                            color: isCurrent
                              ? s.color_hex || 'primary.main'
                              : isDone
                              ? 'success.main'
                              : 'text.secondary',
                          }}
                        >
                          {isDone && !isCurrent && <CheckIcon sx={{ fontSize: 13 }} />}
                          <span>{s.name}</span>
                        </Box>
                        {idx < sortedStates.length - 1 && (
                          <Typography component="span" sx={{ fontSize: 11, color: 'text.disabled' }}>
                            →
                          </Typography>
                        )}
                      </Box>
                    );
                  })}
                </Box>
              </Box>
            )}

            {/* Next Transitions */}
            {canTransition ? (
              loadingTransitions ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <CircularProgress size={14} />
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Loading workflow actions...</Typography>
                </Box>
              ) : validTransitions.length > 0 ? (
                <Box sx={{ display: 'grid', gap: 1 }}>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    {validTransitions.map((t) => {
                      const toState = sortedStates.find((s) => s.id === t.to_state_id);
                      const isBackward = Boolean(
                        toState && currentStateObj && toState.sort_order <= currentStateObj.sort_order,
                      );
                      const isTerminalSuccess =
                        toState?.state_category === 'RESOLVED' || toState?.state_category === 'CLOSED';
                      const isPendingThisApproval = Boolean(t.requires_approval && t.has_pending_approval);
                      const isRoleRestricted = t.is_allowed === false;
                      const stepChainSummary =
                        t.approval_steps && t.approval_steps.length > 0
                          ? ` — Requires approval: ${t.approval_steps
                              .map((s) => {
                                const targets = [...(s.approver_roles ?? []), ...(s.approver_users ?? [])];
                                return `Step ${s.step_order} (${targets.join(', ')})`;
                              })
                              .join(' → ')}`
                          : t.requires_approval
                          ? ' — Requires approval'
                          : '';
                      const tooltipTitle = isRoleRestricted
                        ? `Restricted to role(s): ${t.allowed_roles?.join(', ') || 'Authorized roles'}`
                        : `Move from "${currentStateObj?.name ?? displayIssue.status_name ?? 'current'}" to "${toState?.name ?? 'next stage'}"${stepChainSummary}${isPendingThisApproval ? ' (Approval pending)' : ''}`;
                      return (
                        <Tooltip key={t.id} title={tooltipTitle}>
                          <span>
                            <Button
                              size="small"
                              variant={isBackward ? 'outlined' : 'contained'}
                              color={isBackward ? 'warning' : isTerminalSuccess ? 'success' : 'primary'}
                              disabled={
                                isRoleRestricted ||
                                transitionMutation.isPending ||
                                requestApprovalMutation.isPending ||
                                isPendingThisApproval
                              }
                              startIcon={
                                isRoleRestricted || t.requires_approval ? (
                                  <LockOutlinedIcon sx={{ fontSize: 14 }} />
                                ) : isBackward ? (
                                  <ReplayIcon sx={{ fontSize: 15 }} />
                                ) : (
                                  <ArrowForwardIcon sx={{ fontSize: 15 }} />
                                )
                              }
                              onClick={() => handleTransitionClick(t)}
                              sx={{ textTransform: 'none', fontSize: 12.5, fontWeight: 600 }}
                            >
                              {t.name}
                              {isPendingThisApproval ? ' (Pending)' : ''}
                            </Button>
                          </span>
                        </Tooltip>
                      );
                    })}
                  </Box>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="Optional note for status change (e.g. fix summary, QA test notes)..."
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    disabled={transitionMutation.isPending || requestApprovalMutation.isPending}
                    sx={{
                      bgcolor: 'background.paper',
                      '& .MuiInputBase-input': { fontSize: 12.5, py: 0.75 },
                    }}
                  />
                </Box>
              ) : (
                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontStyle: 'italic' }}>
                  No further workflow transitions available from current state.
                </Typography>
              )
            ) : (
              <Typography sx={{ fontSize: 12, color: 'text.secondary', fontStyle: 'italic' }}>
                Read-only workflow access.
              </Typography>
            )}

            {/* Inline Pending Approval Status & Actions */}
            {pendingBatchRows.length > 0 && (() => {
              const firstRow = pendingBatchRows[0];
              const decidableRow = pendingBatchRows.find((r) => r.can_decide);
              const canCancelBatch = Boolean(
                isAdmin || (currentUser?.id && firstRow.submitter_id === currentUser.id),
              );
              return (
                <Box
                  sx={{
                    mt: 0.5,
                    p: 1.5,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'warning.main',
                    bgcolor: 'rgba(245, 158, 11, 0.06)',
                    display: 'grid',
                    gap: 1,
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      <HourglassEmptyIcon sx={{ fontSize: 16, color: 'warning.main' }} />
                      <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'warning.dark' }}>
                        Pending Approval
                      </Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                        • {firstRow.transition_name || 'Workflow Transition'} requested by{' '}
                        {firstRow.submitter_name || 'Team Member'}
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      {decidableRow && (
                        <>
                          <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={<CheckIcon sx={{ fontSize: 14 }} />}
                            disabled={decideApprovalMutation.isPending}
                            onClick={() => handleApproveStep(decidableRow)}
                            sx={{ textTransform: 'none', fontSize: 12, fontWeight: 600 }}
                          >
                            Approve Step {decidableRow.step_order}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            startIcon={<CloseIcon sx={{ fontSize: 14 }} />}
                            disabled={decideApprovalMutation.isPending}
                            onClick={() => {
                              setRejectApprovalTarget(decidableRow);
                              setRejectApprovalNotes('');
                            }}
                            sx={{ textTransform: 'none', fontSize: 12, fontWeight: 600 }}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {canCancelBatch && (
                        <Button
                          size="small"
                          variant="text"
                          color="inherit"
                          disabled={cancelBatchMutation.isPending}
                          onClick={() => handleCancelApproval(firstRow.approval_batch_id)}
                          sx={{ textTransform: 'none', fontSize: 12, color: 'text.secondary' }}
                        >
                          Cancel Request
                        </Button>
                      )}
                    </Box>
                  </Box>

                  <Box sx={{ display: 'grid', gap: 0.6 }}>
                    {pendingBatchRows.map((step) => {
                      const isApproved = step.approval_status === 'APPROVED';
                      const isActive = step.is_current_step && step.approval_status === 'PENDING';
                      const approverLabel = step.approver_role_name || step.approver_user_name || 'Approver';
                      return (
                        <Box
                          key={step.id}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                            px: 1,
                            py: 0.5,
                            borderRadius: '6px',
                            bgcolor: isActive ? 'background.paper' : 'transparent',
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            {isApproved ? (
                              <CheckCircleIcon sx={{ fontSize: 15, color: 'success.main' }} />
                            ) : isActive ? (
                              <HourglassEmptyIcon sx={{ fontSize: 15, color: 'warning.main' }} />
                            ) : (
                              <LockOutlinedIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                            )}
                            <Typography
                              sx={{
                                fontSize: 12,
                                fontWeight: isActive ? 700 : 500,
                                color: isApproved
                                  ? 'success.main'
                                  : isActive
                                  ? 'text.primary'
                                  : 'text.secondary',
                              }}
                            >
                              Step {step.step_order}: {approverLabel}
                            </Typography>
                          </Box>
                          <Chip
                            size="small"
                            variant={isActive ? 'filled' : 'outlined'}
                            color={isApproved ? 'success' : isActive ? 'warning' : 'default'}
                            label={
                              isApproved
                                ? `Approved${step.decided_by_name ? ` by ${step.decided_by_name}` : ''}`
                                : isActive
                                ? 'Awaiting Decision'
                                : 'Waiting for prior step'
                            }
                            sx={{ height: 20, fontSize: 11, fontWeight: 600 }}
                          />
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              );
            })()}
          </Box>
        )}

        {/* Tabs */}
        <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', px: 3 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 44 }}>
            <Tab label="Details" sx={{ fontSize: 13, minHeight: 44 }} />
            <Tab label={`Comments (${(comments as unknown[]).length})`} sx={{ fontSize: 13, minHeight: 44 }} />
            <Tab label={`History (${(history as unknown[]).length})`} sx={{ fontSize: 13, minHeight: 44 }} />
            <Tab label={`Time Logs (${timeLogs.length})`} sx={{ fontSize: 13, minHeight: 44 }} />
            <Tab label={`Attachments (${attachmentsCount})`} sx={{ fontSize: 13, minHeight: 44 }} />
          </Tabs>
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', px: 3, pb: 3 }}>
          {/* Details Tab */}
          <TabPanel value={tab} index={0}>
            <Box sx={{ display: 'grid', gap: 2 }}>
              {/* Accountability & Ownership Card */}
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 2,
                  p: 2,
                  borderRadius: '10px',
                  bgcolor: 'action.hover',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Avatar sx={{ width: 36, height: 36, fontSize: 13, bgcolor: 'primary.main' }}>
                    {getInitials(displayIssue?.reporter_name || 'Admin')}
                  </Avatar>
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                      Created By (Reporter)
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>
                      {displayIssue?.reporter_name || 'Admin'}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {displayIssue?.created_at ? new Date(displayIssue.created_at).toLocaleDateString() : ''}
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  {(() => {
                    const peopleCount = displayIssue?.assignees?.length ?? 0;
                    const teamCount = displayIssue?.teams?.length ?? 0;
                    const hasPerson = Boolean(displayIssue?.assignee_name);
                    const onlyTeams = !hasPerson && teamCount > 0;

                    return (
                      <>
                        <Avatar sx={{ width: 36, height: 36, fontSize: 13, bgcolor: hasPerson ? 'secondary.main' : onlyTeams ? 'primary.main' : 'action.disabledBackground' }}>
                          {onlyTeams ? <GroupsOutlinedIcon sx={{ fontSize: 18 }} /> : getInitials(displayIssue?.assignee_name || 'Unassigned')}
                        </Avatar>
                        <Box>
                          <Typography sx={{ fontSize: 11, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                            {resolved
                              ? 'Fixed & Resolved By'
                              : onlyTeams
                              ? 'Assigned Team(s)'
                              : peopleCount > 1
                              ? 'Assigned Developers'
                              : 'Assigned Developer'}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>
                              {hasPerson
                                ? displayIssue?.assignee_name
                                : onlyTeams
                                ? displayIssue?.teams?.map((t) => t.name).join(', ')
                                : 'Unassigned'}
                            </Typography>
                            {hasPerson && peopleCount > 1 && (
                              <Chip
                                label={`+${peopleCount - 1} other${peopleCount - 1 === 1 ? '' : 's'}`}
                                size="small"
                                sx={{ height: 18, fontSize: 10, fontWeight: 600 }}
                              />
                            )}
                          </Box>
                          {teamCount > 0 && (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                              {displayIssue?.teams?.map((t) => (
                                <Chip
                                  key={t.id}
                                  icon={<GroupsOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                                  label={t.name}
                                  size="small"
                                  color="primary"
                                  variant="outlined"
                                  sx={{ height: 18, fontSize: 10, fontWeight: 600 }}
                                />
                              ))}
                            </Box>
                          )}
                          {resolved && (
                            <Chip label="Fixed & Verified" size="small" color="success" sx={{ height: 16, fontSize: 9.5, fontWeight: 700, mt: 0.25 }} />
                          )}
                        </Box>
                      </>
                    );
                  })()}
                </Box>
              </Box>

              {[
                { label: 'Project', value: resolvedProjectName },
                { label: 'Category', value: displayIssue?.category },
                { label: 'Issue Type', value: displayIssue?.issue_type_name },
                { label: 'Priority', value: displayIssue?.priority_name || displayIssue?.priority },
                { label: 'Severity', value: displayIssue?.severity_name || displayIssue?.severity },
                { label: 'Sprint', value: displayIssue?.sprint_name },
                { label: 'Milestone', value: displayIssue?.milestone_name },
                { label: 'Module', value: displayIssue?.module_name },
                { label: 'Assignee', value: displayIssue?.assignee_name },
                { label: 'Reporter', value: displayIssue?.reporter_name },
                { label: 'Environment', value: displayIssue?.environment },
                { label: 'Regression', value: displayIssue?.regression_flag ? 'Yes (Regression Bug)' : null },
                { label: 'Est. Hours', value: displayIssue?.estimated_hours !== undefined && displayIssue?.estimated_hours !== null ? `${displayIssue.estimated_hours}h` : null },
                { label: 'Actual Hours', value: displayIssue?.actual_hours !== undefined && displayIssue?.actual_hours !== null ? `${displayIssue.actual_hours}h` : null },
                { label: 'Created', value: displayIssue?.created_at ? new Date(displayIssue.created_at).toLocaleString() : null },
                { label: 'Closed At', value: displayIssue?.closed_at ? new Date(displayIssue.closed_at).toLocaleString() : null },
                { label: 'Due Date', value: displayIssue?.due_date ? new Date(displayIssue.due_date).toLocaleDateString() : null },
              ].map(({ label, value }) => value ? (
                <Box key={label} sx={{ display: 'flex', gap: 2 }}>
                  <Typography sx={{ width: 110, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{value}</Typography>
                </Box>
              ) : null)}

              {/* Assigned Teams */}
              {Boolean(displayIssue?.teams?.length) && (
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Typography sx={{ width: 110, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>Assigned Teams</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                    {displayIssue?.teams?.map((t) => (
                      <Chip key={t.id} label={t.name} size="small" color="primary" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                    ))}
                  </Box>
                </Box>
              )}

              {/* Bug SLA Status */}
              {Boolean(displayIssue?.sla_status) && (
                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor:
                      displayIssue?.sla_status === 'BREACHED'
                        ? 'error.main'
                        : displayIssue?.sla_status === 'AT_RISK'
                        ? 'warning.main'
                        : 'divider',
                    bgcolor:
                      displayIssue?.sla_status === 'BREACHED'
                        ? 'rgba(239, 68, 68, 0.06)'
                        : displayIssue?.sla_status === 'AT_RISK'
                        ? 'rgba(245, 158, 11, 0.06)'
                        : 'action.hover',
                    display: 'grid',
                    gap: 0.75,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>
                      Bug Priority SLA ({displayIssue?.sla_target_hours ?? '-'}h target)
                    </Typography>
                    <Chip
                      size="small"
                      label={
                        displayIssue?.sla_status === 'BREACHED'
                          ? `Breached (${Math.abs(displayIssue?.sla_remaining_hours ?? 0).toFixed(1)}h overdue)`
                          : displayIssue?.sla_status === 'AT_RISK'
                          ? `At Risk (${(displayIssue?.sla_remaining_hours ?? 0).toFixed(1)}h left)`
                          : displayIssue?.sla_status === 'MET'
                          ? 'SLA Met'
                          : `On Track (${(displayIssue?.sla_remaining_hours ?? 0).toFixed(1)}h left)`
                      }
                      color={
                        displayIssue?.sla_status === 'BREACHED'
                          ? 'error'
                          : displayIssue?.sla_status === 'AT_RISK'
                          ? 'warning'
                          : 'success'
                      }
                      variant={displayIssue?.sla_status === 'MET' || displayIssue?.sla_status === 'ON_TRACK' ? 'outlined' : 'filled'}
                      sx={{ height: 22, fontSize: 11, fontWeight: 700 }}
                    />
                  </Box>
                  {displayIssue?.sla_due_at && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      Due: {new Date(displayIssue.sla_due_at).toLocaleString()}
                    </Typography>
                  )}
                  {displayIssue?.sla_escalated_at && displayIssue?.sla_escalated_to && (
                    <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'error.main' }}>
                      Reported to {displayIssue.sla_escalated_to} on {new Date(displayIssue.sla_escalated_at).toLocaleString()}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Co-Assignees */}
              {Boolean(displayIssue?.assignees?.length && displayIssue.assignees.length > 1) && (
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Typography sx={{ width: 110, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>Co-Assignees</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                    {displayIssue?.assignees?.map((a) => (
                      <Chip key={a.id} label={a.name} size="small" variant="filled" sx={{ height: 22, fontSize: 11 }} />
                    ))}
                  </Box>
                </Box>
              )}

              {Boolean(displayIssue?.steps_to_reproduce) && (
                <>
                  <Divider />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1, color: 'error.main' }}>
                      Steps to Reproduce
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-wrap', bgcolor: 'action.hover', p: 1.5, borderRadius: 1 }}>
                      {displayIssue?.steps_to_reproduce}
                    </Typography>
                  </Box>
                </>
              )}

              {(Boolean(displayIssue?.expected_behavior) || Boolean(displayIssue?.actual_behavior)) && (
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
                  {Boolean(displayIssue?.expected_behavior) && (
                    <Box>
                      <Typography sx={{ fontSize: 12.5, fontWeight: 600, mb: 0.5, color: 'success.main' }}>
                        Expected Behavior
                      </Typography>
                      <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', bgcolor: 'action.hover', p: 1.25, borderRadius: 1 }}>
                        {displayIssue?.expected_behavior}
                      </Typography>
                    </Box>
                  )}
                  {Boolean(displayIssue?.actual_behavior) && (
                    <Box>
                      <Typography sx={{ fontSize: 12.5, fontWeight: 600, mb: 0.5, color: 'warning.main' }}>
                        Actual Behavior
                      </Typography>
                      <Typography sx={{ fontSize: 13, whiteSpace: 'pre-wrap', bgcolor: 'action.hover', p: 1.25, borderRadius: 1 }}>
                        {displayIssue?.actual_behavior}
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}

              {Boolean(displayIssue?.description) && (
                <>
                  <Divider />
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>Description</Typography>
                    <Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap', color: 'text.secondary' }}>
                      {displayIssue?.description}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </TabPanel>

          {/* Comments Tab */}
          <TabPanel value={tab} index={1}>
            {loadingComments ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            ) : (comments as Record<string, unknown>[]).length === 0 ? (
              <Typography sx={{ color: 'text.secondary', fontSize: 14, py: 2 }}>No comments yet.</Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 2 }}>
                {(comments as Record<string, unknown>[]).map((c) => {
                  const cid = String(c.id ?? '');
                  const body = String(c.comment_body ?? c.content ?? '');
                  const isOwn = Boolean(currentUser?.id && String(c.user_id ?? '') === currentUser.id);
                  const canModify = canComment && (isAdmin || isOwn);
                  const isEditingThis = editingCommentId === cid;

                  return (
                    <Box key={cid} sx={{ display: 'flex', gap: 1.5, p: 1.25, borderRadius: 1.5, bgcolor: c.is_internal ? 'rgba(234, 179, 8, 0.08)' : 'transparent', border: c.is_internal ? '1px solid rgba(234, 179, 8, 0.3)' : 'none' }}>
                      <Avatar sx={{ width: 32, height: 32, fontSize: 13 }}>
                        {getInitials(String(c.author_name ?? 'U'))}
                      </Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                          <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{String(c.author_name ?? 'User')}</Typography>
                            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                              {c.created_at ? new Date(String(c.created_at)).toLocaleString() : ''}
                            </Typography>
                            {Boolean(c.is_internal) && (
                              <Chip label="Internal" size="small" color="warning" variant="outlined" sx={{ height: 18, fontSize: 10, fontWeight: 600 }} />
                            )}
                            {Boolean(c.is_edited) && (
                              <Typography sx={{ fontSize: 10.5, color: 'text.secondary', fontStyle: 'italic' }}>(edited)</Typography>
                            )}
                          </Box>
                          {canModify && !isEditingThis && (
                            <Box sx={{ display: 'flex', gap: 0.25 }}>
                              <IconButton
                                size="small"
                                aria-label="Edit comment"
                                onClick={() => {
                                  setEditingCommentId(cid);
                                  setEditingCommentBody(body);
                                }}
                              >
                                <EditOutlinedIcon sx={{ fontSize: 15 }} />
                              </IconButton>
                              <IconButton
                                size="small"
                                color="error"
                                aria-label="Delete comment"
                                onClick={() => handleDeleteComment(cid)}
                              >
                                <DeleteOutlinedIcon sx={{ fontSize: 15 }} />
                              </IconButton>
                            </Box>
                          )}
                        </Box>

                        {isEditingThis ? (
                          <Box sx={{ display: 'grid', gap: 1, mt: 0.5 }}>
                            <TextField
                              size="small"
                              multiline
                              minRows={2}
                              fullWidth
                              value={editingCommentBody}
                              onChange={(e) => setEditingCommentBody(e.target.value)}
                            />
                            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                              <Button size="small" onClick={() => { setEditingCommentId(null); setEditingCommentBody(''); }}>
                                Cancel
                              </Button>
                              <Button
                                size="small"
                                variant="contained"
                                disabled={!editingCommentBody.trim() || updateComment.isPending}
                                onClick={() => handleSaveEditedComment(cid)}
                              >
                                Save
                              </Button>
                            </Box>
                          </Box>
                        ) : (
                          <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{body}</Typography>
                        )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}

            {/* Add comment */}
            {canComment ? (
              <Box sx={{ mt: 3, display: 'grid', gap: 1 }}>
                <TextField
                  multiline
                  minRows={2}
                  fullWidth
                  placeholder="Write a comment or fix note..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  size="small"
                />
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={isInternalComment}
                        onChange={(e) => setIsInternalComment(e.target.checked)}
                      />
                    }
                    label={<Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>Internal note (team only)</Typography>}
                  />
                  <Button
                    variant="contained"
                    size="small"
                    endIcon={addComment.isPending ? <CircularProgress size={14} color="inherit" /> : <SendIcon sx={{ fontSize: 15 }} />}
                    onClick={handleSendComment}
                    disabled={!commentText.trim() || addComment.isPending}
                    sx={{ textTransform: 'none' }}
                  >
                    Post Comment
                  </Button>
                </Box>
              </Box>
            ) : (
              <Typography sx={{ mt: 3, fontSize: 12.5, color: 'text.secondary', fontStyle: 'italic' }}>
                You have read-only access to issue comments.
              </Typography>
            )}
          </TabPanel>

          {/* History Tab */}
          <TabPanel value={tab} index={2}>
            {loadingHistory ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            ) : (history as Record<string, unknown>[]).length === 0 ? (
              <Typography sx={{ color: 'text.secondary', fontSize: 14, py: 2 }}>No history recorded yet.</Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 1.5 }}>
                {(history as Record<string, unknown>[]).map((h) => (
                  <Box key={String(h.id ?? '')} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                    <HistoryIcon sx={{ fontSize: 16, color: 'text.secondary', mt: 0.25 }} />
                    <Box>
                      <Typography sx={{ fontSize: 13 }}>
                        <strong>{String(h.changed_by_name ?? 'System')}</strong> changed{' '}
                        <strong>{formatFieldLabel(String(h.field_name ?? ''))}</strong>
                        {h.old_value ? <> from <em>&quot;{String(h.old_value)}&quot;</em></> : null}
                        {h.new_value ? <> to <em>&quot;{String(h.new_value)}&quot;</em></> : null}
                      </Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                        {h.changed_at || h.created_at
                          ? new Date(String(h.changed_at ?? h.created_at)).toLocaleString()
                          : ''}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </TabPanel>

          {/* Time Tracking Tab */}
          <TabPanel value={tab} index={3}>
            <Box sx={{ display: 'grid', gap: 2.5 }}>
              <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                  <Box>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                      Work Progress
                    </Typography>
                    <Typography sx={{ fontSize: 18, fontWeight: 700 }}>
                      {displayIssue?.actual_hours ?? 0}h{' '}
                      <Typography component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>
                        logged / {displayIssue?.estimated_hours ? `${displayIssue.estimated_hours}h estimated` : 'no estimate'}
                      </Typography>
                    </Typography>
                  </Box>
                  {canLogTime && !isClosed && (
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() => setLogTimeOpen(true)}
                      sx={{ textTransform: 'none', fontSize: 12.5 }}
                    >
                      Log Time
                    </Button>
                  )}
                  {canLogTime && isClosed && (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      Reopen item to log time
                    </Typography>
                  )}
                </Box>

                {Boolean(displayIssue?.estimated_hours && Number(displayIssue.estimated_hours) > 0) && (
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, ((Number(displayIssue?.actual_hours || 0) / Number(displayIssue?.estimated_hours || 1)) * 100))}
                    sx={{ height: 6, borderRadius: 1 }}
                  />
                )}
              </Box>

              {loadingTimeLogs ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
              ) : timeLogs.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 4 }}>
                  <AccessTimeOutlinedIcon sx={{ fontSize: 32, color: 'text.disabled', mb: 1 }} />
                  <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>No work time logged on this bug yet.</Typography>
                  {canLogTime && !isClosed && (
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<AddIcon />}
                      onClick={() => setLogTimeOpen(true)}
                      sx={{ mt: 1.5, textTransform: 'none' }}
                    >
                      Log First Work Entry
                    </Button>
                  )}
                </Box>
              ) : (
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                  {timeLogs.map((log) => (
                    <Box
                      key={log.id}
                      sx={{
                        p: 1.75,
                        borderRadius: 1,
                        border: '1px solid',
                        borderColor: 'divider',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                      }}
                    >
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Avatar sx={{ width: 24, height: 24, fontSize: 10, bgcolor: 'primary.light' }}>
                            {log.user_name ? log.user_name.slice(0, 2).toUpperCase() : 'U'}
                          </Avatar>
                          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{log.user_name || 'Team Member'}</Typography>
                          <Chip label={log.activity_type} size="small" variant="outlined" sx={{ height: 20, fontSize: 10.5 }} />
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: 'primary.main' }}>
                            {Number(log.hours).toFixed(1)}h
                          </Typography>
                          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                            {log.spent_date}
                          </Typography>
                        </Box>
                      </Box>
                      {log.description && (
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', pl: 4 }}>
                          {log.description}
                        </Typography>
                      )}
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          </TabPanel>

          {/* Attachments Tab */}
          <TabPanel value={tab} index={4}>
            {displayIssue?.id && (
              <IssueAttachmentsPanel
                issueId={displayIssue.id}
                canUpload={canUpdate}
                canDelete={canDelete || isAdmin}
                currentUserId={currentUser?.id}
              />
            )}
          </TabPanel>
        </Box>

        {canLogTime && displayIssue && (
          <LogTimeModal
            open={logTimeOpen}
            onClose={() => setLogTimeOpen(false)}
            presetIssue={{
              id: displayIssue.id,
              key: displayIssue.issue_key ?? (displayIssue.issue_number ? String(displayIssue.issue_number) : undefined),
              title: displayIssue.title,
            }}
          />
        )}
      </Drawer>

      {/* Edit Issue Modal */}
      {canUpdate && (
        <EditIssueModal
          open={editOpen}
          issue={displayIssue}
          onClose={() => setEditOpen(false)}
        />
      )}

      {/* Required Fields Dialog for Custom Workflow Transitions */}
      <Dialog
        open={Boolean(pendingTransition)}
        onClose={() => setPendingTransition(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          {pendingTransition?.name} — {pendingTransition?.requires_time_log ? 'Log Work & Details' : 'Required Details'}
        </DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          {(pendingTransition?.required_fields ?? []).map((fieldKey) => (
            <TextField
              key={fieldKey}
              label={`${formatFieldLabel(fieldKey)} *`}
              size="small"
              fullWidth
              value={requiredFieldValues[fieldKey] ?? ''}
              onChange={(e) =>
                setRequiredFieldValues((prev) => ({ ...prev, [fieldKey]: e.target.value }))
              }
            />
          ))}
          {pendingTransition?.requires_time_log && (
            <Box sx={{ display: 'grid', gap: 1.5, p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary' }}>
                Work Hours (Optional)
              </Typography>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
                <TextField
                  label="Hours Worked"
                  type="number"
                  size="small"
                  slotProps={{ htmlInput: { min: 0.1, max: 24, step: 0.25 } }}
                  placeholder="e.g. 1.5"
                  value={transitionHours}
                  onChange={(e) => setTransitionHours(e.target.value)}
                />
                <TextField
                  label="Date Worked"
                  type="date"
                  size="small"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={transitionSpentDate}
                  onChange={(e) => setTransitionSpentDate(e.target.value)}
                />
              </Box>
              <TextField
                label="Activity Type"
                select
                size="small"
                slotProps={{ select: { native: true } }}
                value={transitionActivityType}
                onChange={(e) => setTransitionActivityType(e.target.value)}
              >
                <option value="Bug Fixing">Bug Fixing</option>
                <option value="Investigation">Investigation</option>
                <option value="Code Review">Code Review</option>
                <option value="Testing">Testing</option>
                <option value="Development">Development</option>
              </TextField>
            </Box>
          )}
          <TextField
            label="Optional Transition Note"
            size="small"
            fullWidth
            multiline
            minRows={2}
            value={transitionNote}
            onChange={(e) => setTransitionNote(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setPendingTransition(null)} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmRequiredTransition}
            disabled={transitionMutation.isPending || requestApprovalMutation.isPending}
            sx={{ textTransform: 'none' }}
          >
            {pendingTransition?.name}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          Delete {displayIssue?.issue_key || 'Issue'}?
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            Are you sure you want to delete <strong>{displayIssue?.title}</strong>? It will be removed from active issue lists.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmDeleteOpen(false)} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteIssue}
            disabled={deleteIssueMutation.isPending}
            sx={{ textTransform: 'none' }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reject Approval Step Dialog */}
      <Dialog
        open={Boolean(rejectApprovalTarget)}
        onClose={() => setRejectApprovalTarget(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          Reject Step {rejectApprovalTarget?.step_order ?? ''} Approval
        </DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: '12px !important' }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Rejecting{' '}
            <strong>{rejectApprovalTarget?.transition_name || 'this transition'}</strong> will
            cancel the remaining approval steps for this request.
          </Typography>
          <TextField
            label="Reason (optional)"
            size="small"
            fullWidth
            multiline
            minRows={2}
            placeholder="Explain why this approval request is being rejected..."
            value={rejectApprovalNotes}
            onChange={(e) => setRejectApprovalNotes(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => setRejectApprovalTarget(null)}
            sx={{ textTransform: 'none' }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmRejectApproval}
            disabled={decideApprovalMutation.isPending}
            sx={{ textTransform: 'none' }}
          >
            Confirm Reject
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
