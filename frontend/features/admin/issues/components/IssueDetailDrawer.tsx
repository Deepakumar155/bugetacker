'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import HistoryIcon from '@mui/icons-material/History';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import AddIcon from '@mui/icons-material/Add';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useIssueDetail, useIssueComments, useIssueHistory } from '../hooks/useIssueDetail';
import { useAddIssueComment } from '../hooks/useAddIssueComment';
import { useIssueTimeLogs } from '@/features/admin/timesheet/hooks/useTimeLogs';
import LogTimeModal from '@/features/admin/timesheet/components/LogTimeModal';
import IssueStatusBadge from './IssueStatusBadge';
import PriorityBadge from './PriorityBadge';
import type { Issue } from '../types/issues.types';
import { getInitials } from '@/lib/utils';

interface Props {
  issue: Issue | null;
  open: boolean;
  onClose: () => void;
}

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

export default function IssueDetailDrawer({ issue, open, onClose }: Props) {
  const { canAny } = useTenantPermissions();
  const canComment = canAny(PERMISSIONS.issuesComment);
  const canLogTime = canAny(PERMISSIONS.timesheetsWrite);

  const [tab, setTab] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [logTimeOpen, setLogTimeOpen] = useState(false);
  const toast = useToast();

  const { data: detail } = useIssueDetail(issue?.id ?? null);
  const { data: comments = [], isLoading: loadingComments } = useIssueComments(issue?.id ?? null);
  const { data: history = [], isLoading: loadingHistory } = useIssueHistory(issue?.id ?? null);
  const { data: timeLogs = [], isLoading: loadingTimeLogs } = useIssueTimeLogs(issue?.id ?? null);
  const addComment = useAddIssueComment(issue?.id ?? '');

  const handleSendComment = () => {
    if (!commentText.trim()) return;
    addComment.mutate(commentText.trim(), {
      onSuccess: () => { setCommentText(''); toast.success('Comment added'); },
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  const displayIssue = (detail as Issue) ?? issue;

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 640 }, bgcolor: 'background.default' } } }}
    >
      {/* Header */}
      <Box sx={{ px: 3, py: 2, display: 'flex', alignItems: 'flex-start', gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ color: 'text.secondary', fontSize: 12 }}>
            {displayIssue?.issue_number ?? displayIssue?.category ?? 'Issue'}
          </Typography>
          <Typography sx={{ fontWeight: 600, fontSize: 16, mt: 0.25 }}>
            {displayIssue?.title ?? '—'}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
            <IssueStatusBadge statusName={displayIssue?.status_name} statusColor={displayIssue?.status_color} />
            <PriorityBadge priority={displayIssue?.priority} />
          </Box>
        </Box>
        <IconButton onClick={onClose} size="small"><CloseIcon fontSize="small" /></IconButton>
      </Box>

      {/* Tabs */}
      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', px: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 44 }}>
          <Tab label="Details" sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab label={`Comments (${(comments as unknown[]).length})`} sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab label="History" sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab label={`Time Logs (${timeLogs.length})`} sx={{ fontSize: 13, minHeight: 44 }} />
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 3 }}>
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
                  const isResolved = displayIssue?.status_name?.toUpperCase() === 'CLOSED' || displayIssue?.status_name?.toUpperCase() === 'RESOLVED';

                  return (
                    <>
                      <Avatar sx={{ width: 36, height: 36, fontSize: 13, bgcolor: hasPerson ? 'secondary.main' : onlyTeams ? 'primary.main' : 'action.disabledBackground' }}>
                        {onlyTeams ? <GroupsOutlinedIcon sx={{ fontSize: 18 }} /> : getInitials(displayIssue?.assignee_name || 'Unassigned')}
                      </Avatar>
                      <Box>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase' }}>
                          {isResolved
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
                        {isResolved && (
                          <Chip label="Fixed" size="small" color="success" sx={{ height: 16, fontSize: 9.5, fontWeight: 700, mt: 0.25 }} />
                        )}
                      </Box>
                    </>
                  );
                })()}
              </Box>
            </Box>
            {[
              { label: 'Project', value: displayIssue?.project_name },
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
              { label: 'Est. Hours', value: displayIssue?.estimated_hours ? `${displayIssue.estimated_hours}h` : null },
              { label: 'Actual Hours', value: displayIssue?.actual_hours ? `${displayIssue.actual_hours}h` : null },
              { label: 'Created', value: displayIssue?.created_at ? new Date(displayIssue.created_at).toLocaleString() : null },
              { label: 'Closed At', value: displayIssue?.closed_at ? new Date(displayIssue.closed_at).toLocaleString() : null },
              { label: 'Due Date', value: displayIssue?.due_date ? new Date(displayIssue.due_date).toLocaleDateString() : null },
            ].map(({ label, value }) => value ? (
              <Box key={label} sx={{ display: 'flex', gap: 2 }}>
                <Typography sx={{ width: 110, fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{value}</Typography>
              </Box>
            ) : null)}

            {/* Assigned Teams (Squads) */}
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
              {(comments as Record<string, unknown>[]).map((c) => (
                <Box key={String(c.id ?? '')} sx={{ display: 'flex', gap: 1.5 }}>
                  <Avatar sx={{ width: 32, height: 32, fontSize: 13 }}>
                    {String(c.author_name ?? 'U')[0].toUpperCase()}
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.5 }}>
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{String(c.author_name ?? 'User')}</Typography>
                      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                        {c.created_at ? new Date(String(c.created_at)).toLocaleString() : ''}
                      </Typography>
                    </Box>
                    <Typography sx={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{String(c.content ?? '')}</Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}

          {/* Add comment */}
          {canComment ? (
            <Box sx={{ mt: 3, display: 'flex', gap: 1 }}>
              <TextField
                multiline
                minRows={2}
                fullWidth
                placeholder="Write a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                size="small"
                sx={{ fontSize: 14 }}
              />
              <IconButton
                onClick={handleSendComment}
                disabled={!commentText.trim() || addComment.isPending}
                color="primary"
                sx={{ alignSelf: 'flex-end' }}
              >
                {addComment.isPending ? <CircularProgress size={20} /> : <SendIcon />}
              </IconButton>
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
                      <strong>{String(h.field_name ?? '')}</strong>
                      {h.old_value ? <> from <em>&quot;{String(h.old_value)}&quot;</em></> : null}
                      {h.new_value ? <> to <em>&quot;{String(h.new_value)}&quot;</em></> : null}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                      {h.changed_at ? new Date(String(h.changed_at)).toLocaleString() : ''}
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
            {/* Hours Summary Card */}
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
                {canLogTime && (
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
              </Box>

              {Boolean(displayIssue?.estimated_hours && Number(displayIssue.estimated_hours) > 0) && (
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, ((Number(displayIssue?.actual_hours || 0) / Number(displayIssue.estimated_hours)) * 100))}
                  sx={{ height: 6, borderRadius: 1 }}
                />
              )}
            </Box>

            {/* List of Time Logs */}
            {loadingTimeLogs ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>
            ) : timeLogs.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <AccessTimeOutlinedIcon sx={{ fontSize: 32, color: 'text.disabled', mb: 1 }} />
                <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>No work time logged on this bug yet.</Typography>
                {canLogTime && (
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
      </Box>

      {canLogTime && displayIssue && (
        <LogTimeModal
          open={logTimeOpen}
          onClose={() => setLogTimeOpen(false)}
          presetIssue={{
            id: displayIssue.id,
            key: displayIssue.issue_number ? `#${displayIssue.issue_number}` : undefined,
            title: displayIssue.title,
          }}
        />
      )}
    </Drawer>

  );
}
