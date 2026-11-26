'use client';

import { useState } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import { alpha } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import { tenantRoute } from '@/lib/tenant-path';
import { overlay } from '@/lib/ui-colors';
import type {
  DashboardActivityHour,
  DashboardApprovalItem,
  DashboardIssueItem,
} from '../types/dashboard.types';

interface MyWorkAndApprovalsSectionProps {
  myIssues: DashboardIssueItem[];
  recentIssues: DashboardIssueItem[];
  approvals: DashboardApprovalItem[];
  pendingTimesheets: number;
  loggedHours: number;
  activityHours: DashboardActivityHour[];
  showIssues: boolean;
  showTimesheets: boolean;
  days: number;
  slug: string;
  loading: boolean;
}

export default function MyWorkAndApprovalsSection({
  myIssues,
  recentIssues,
  approvals,
  pendingTimesheets,
  loggedHours,
  activityHours,
  showIssues,
  showTimesheets,
  days,
  slug,
  loading,
}: MyWorkAndApprovalsSectionProps) {
  const [issueTab, setIssueTab] = useState<'assigned' | 'recent'>('assigned');
  const activeIssues = issueTab === 'assigned' ? myIssues : recentIssues;

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: {
          xs: '1fr',
          lg: showIssues ? '7fr 5fr' : '1fr',
        },
      }}
    >
      {showIssues && (
        <Card sx={{ p: 3.5, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2.5, flexWrap: 'wrap' }}>
            <Box>
              <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Work Queue</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.35 }}>
                Your assigned open bugs and recent workspace activity
              </Typography>
            </Box>

            <Tabs
              value={issueTab}
              onChange={(_, v: 'assigned' | 'recent') => setIssueTab(v)}
              sx={{
                minHeight: 32,
                '& .MuiTab-root': { minHeight: 32, py: 0.5, px: 1.5, fontSize: 12.5, textTransform: 'none' },
              }}
            >
              <Tab value="assigned" label={`Assigned to Me (${myIssues.length})`} />
              <Tab value="recent" label="Recently Updated" />
            </Tabs>
          </Box>

          {loading ? (
            <Box sx={{ display: 'grid', gap: 1.25 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} variant="rounded" height={58} sx={{ borderRadius: '12px' }} />
              ))}
            </Box>
          ) : activeIssues.length === 0 ? (
            <Box sx={{ flex: 1, minHeight: 190, display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
              <Box sx={{ textAlign: 'center' }}>
                <TaskAltOutlinedIcon sx={{ fontSize: 34, opacity: 0.45, mb: 0.75 }} />
                <Typography sx={{ fontSize: 14 }}>
                  {issueTab === 'assigned'
                    ? 'No open bugs or issues assigned to you right now.'
                    : 'No accessible issues found.'}
                </Typography>
              </Box>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.25 }}>
              {activeIssues.map((iss) => (
                <Box
                  key={iss.id}
                  component={Link}
                  href={tenantRoute(slug, 'issues')}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                    px: 2,
                    py: 1.5,
                    borderRadius: '12px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: (t) => overlay(t, 0.02),
                    textDecoration: 'none',
                    color: 'inherit',
                    transition: 'border-color 150ms ease, background-color 150ms ease',
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: (t) => overlay(t, 0.05),
                    },
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.35 }}>
                      <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'primary.main' }}>
                        {iss.issue_key}
                      </Typography>
                      {iss.project_name && (
                        <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>
                          · {iss.project_name}
                        </Typography>
                      )}
                    </Box>
                    <Typography noWrap sx={{ fontSize: 14.5, fontWeight: 600 }}>
                      {iss.title}
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                    <Chip
                      label={iss.priority_name}
                      size="small"
                      sx={{
                        height: 23,
                        fontSize: 11.5,
                        fontWeight: 600,
                        bgcolor: alpha(iss.priority_color || '#6366F1', 0.16),
                        color: iss.priority_color || '#6366F1',
                      }}
                    />
                    <Chip
                      label={iss.status_name}
                      size="small"
                      sx={{
                        height: 23,
                        fontSize: 11.5,
                        fontWeight: 600,
                        bgcolor: alpha(iss.status_color || '#6366F1', 0.16),
                        color: iss.status_color || '#6366F1',
                      }}
                    />
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>
      )}

      <Box sx={{ display: 'grid', gap: 3, alignContent: 'start' }}>
        <Card sx={{ p: 3.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Box>
              <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Approvals Awaiting You</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.25 }}>
                Workflow transitions & timesheets needing review
              </Typography>
            </Box>
            <Box
              component={Link}
              href={tenantRoute(slug, 'approvals')}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                fontSize: 13,
                fontWeight: 600,
                color: 'primary.main',
                textDecoration: 'none',
                '&:hover': { textDecoration: 'underline' },
              }}
            >
              Inbox <ArrowForwardIcon sx={{ fontSize: 15 }} />
            </Box>
          </Box>

          {loading ? (
            <Skeleton variant="rounded" height={110} sx={{ borderRadius: '12px' }} />
          ) : approvals.length === 0 && pendingTimesheets === 0 ? (
            <Box sx={{ py: 2.5, display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
              <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 24, opacity: 0.5 }} />
              <Typography sx={{ fontSize: 13.5 }}>
                All workflow & timesheet approvals are up to date.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.25 }}>
              {approvals.map((a) => (
                <Box
                  key={a.id}
                  sx={{
                    p: 1.75,
                    borderRadius: '12px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: (t) => overlay(t, 0.025),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      {a.issue_key ? `${a.issue_key}: ` : ''}
                      {a.issue_title || a.transition_name || 'Workflow Approval'}
                    </Typography>
                    <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
                      {a.transition_name} · Step {a.step_order}/{a.total_steps}
                      {a.submitter_name ? ` · by ${a.submitter_name}` : ''}
                    </Typography>
                  </Box>
                  <Button
                    component={Link}
                    href={tenantRoute(slug, 'approvals')}
                    size="small"
                    variant="outlined"
                    sx={{ borderRadius: '8px', fontSize: 12, flexShrink: 0 }}
                  >
                    Review
                  </Button>
                </Box>
              ))}

              {pendingTimesheets > 0 && (
                <Box
                  sx={{
                    p: 1.75,
                    borderRadius: '12px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: alpha('#8B5CF6', 0.08),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                    {pendingTimesheets} submitted timesheet{pendingTimesheets === 1 ? '' : 's'} pending approval
                  </Typography>
                  <Button
                    component={Link}
                    href={tenantRoute(slug, 'timesheet')}
                    size="small"
                    variant="outlined"
                    sx={{ borderRadius: '8px', fontSize: 12, flexShrink: 0 }}
                  >
                    Open
                  </Button>
                </Box>
              )}
            </Box>
          )}
        </Card>

        {showTimesheets && (
          <Card sx={{ p: 3.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <AccessTimeOutlinedIcon sx={{ fontSize: 20, color: 'primary.main' }} />
                <Box>
                  <Typography sx={{ fontSize: 16.5, fontWeight: 700 }}>Logged Effort</Typography>
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                    {loggedHours} hrs recorded in last {days} days
                  </Typography>
                </Box>
              </Box>
              <Button
                component={Link}
                href={tenantRoute(slug, 'timesheet')}
                size="small"
                sx={{ fontSize: 12.5 }}
              >
                Timesheet
              </Button>
            </Box>

            {loading ? (
              <Skeleton variant="rounded" height={60} sx={{ borderRadius: '10px' }} />
            ) : activityHours.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                No time logs recorded in this window.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid', gap: 1.1 }}>
                {activityHours.map((act) => {
                  const pct = loggedHours > 0 ? Math.round((act.hours / loggedHours) * 100) : 0;
                  return (
                    <Box key={act.activity}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, mb: 0.35 }}>
                        <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>{act.activity}</Typography>
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                          {act.hours}h ({pct}%)
                        </Typography>
                      </Box>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        sx={{
                          height: 5,
                          borderRadius: 3,
                          bgcolor: alpha('#0EA5E9', 0.14),
                          '& .MuiLinearProgress-bar': { bgcolor: '#0EA5E9', borderRadius: 3 },
                        }}
                      />
                    </Box>
                  );
                })}
              </Box>
            )}
          </Card>
        )}
      </Box>
    </Box>
  );
}
