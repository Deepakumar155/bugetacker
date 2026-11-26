'use client';

import Box from '@mui/material/Box';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import StatCard from '@/components/data-display/StatCard/StatCard';
import { tenantRoute } from '@/lib/tenant-path';
import type { WorkspaceDashboardSummary } from '../types/dashboard.types';

interface ExecutiveKpiRowProps {
  data?: WorkspaceDashboardSummary;
  loading: boolean;
  slug: string;
  days: number;
}

export default function ExecutiveKpiRow({ data, loading, slug, days }: ExecutiveKpiRowProps) {
  const kpis = data?.kpis;
  const vis = data?.visibility;

  const activeProjects = kpis?.active_projects ?? 0;
  const activeIssues = (kpis?.open_issues ?? 0) + (kpis?.in_progress_issues ?? 0);
  const criticalHigh = kpis?.critical_high_open ?? 0;
  const resolutionRate = kpis?.resolution_rate ?? 0;
  const closedIssues = kpis?.closed_issues ?? 0;
  const pendingApprovals = kpis?.pending_approvals_total ?? 0;
  const wfApprovals = kpis?.pending_workflow_approvals ?? 0;
  const tsApprovals = kpis?.pending_timesheet_approvals ?? 0;

  const showFourthAsApprovals = pendingApprovals > 0 || (!vis?.tests && !vis?.users);

  const cards: Array<{
    key: string;
    label: string;
    value: string | number;
    subtitle: string;
    icon: typeof FolderOpenOutlinedIcon;
    tone: 'indigo' | 'amber' | 'green' | 'blue' | 'purple' | 'cyan';
    href: string;
  }> = [];

  if (loading || vis?.projects) {
    cards.push({
      key: 'projects',
      label: 'Active Projects',
      value: activeProjects,
      subtitle: activeProjects === 1 ? '1 active workspace project' : `${activeProjects} assigned active projects`,
      icon: FolderOpenOutlinedIcon,
      tone: 'indigo',
      href: tenantRoute(slug, 'projects'),
    });
  }

  if (loading || vis?.issues) {
    cards.push({
      key: 'open-issues',
      label: 'Open & Active Bugs',
      value: activeIssues,
      subtitle: criticalHigh > 0 ? `${criticalHigh} Critical / High priority` : `${kpis?.in_progress_issues ?? 0} currently in progress`,
      icon: BugReportOutlinedIcon,
      tone: 'amber',
      href: tenantRoute(slug, 'issues'),
    });

    cards.push({
      key: 'resolution-rate',
      label: 'Resolution Rate',
      value: `${resolutionRate}%`,
      subtitle: `${closedIssues} resolved in last ${days}d`,
      icon: TaskAltOutlinedIcon,
      tone: 'green',
      href: tenantRoute(slug, 'issues'),
    });
  }

  if (loading || showFourthAsApprovals) {
    const approvalParts: string[] = [];
    if (wfApprovals > 0) approvalParts.push(`${wfApprovals} workflow`);
    if (tsApprovals > 0) approvalParts.push(`${tsApprovals} timesheet`);
    cards.push({
      key: 'pending-approvals',
      label: 'Pending Your Action',
      value: pendingApprovals,
      subtitle: approvalParts.length > 0 ? `${approvalParts.join(' · ')} awaiting review` : 'All approvals caught up',
      icon: AssignmentTurnedInOutlinedIcon,
      tone: pendingApprovals > 0 ? 'purple' : 'blue',
      href: wfApprovals === 0 && tsApprovals > 0 ? tenantRoute(slug, 'timesheet') : tenantRoute(slug, 'approvals'),
    });
  } else if (vis?.tests) {
    cards.push({
      key: 'qa-pass',
      label: 'QA Pass Rate',
      value: `${kpis?.test_pass_rate ?? 0}%`,
      subtitle: `${kpis?.passed_executions ?? 0} of ${kpis?.test_executions ?? 0} executions passed`,
      icon: ScienceOutlinedIcon,
      tone: 'cyan',
      href: tenantRoute(slug, 'test-management'),
    });
  } else if (vis?.users) {
    cards.push({
      key: 'team-members',
      label: 'Active Members',
      value: kpis?.active_members ?? 0,
      subtitle: 'Workspace collaborators',
      icon: GroupsOutlinedIcon,
      tone: 'blue',
      href: tenantRoute(slug, 'users'),
    });
  }

  if (cards.length === 0) return null;

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2.5,
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, 1fr)',
          lg: `repeat(${Math.min(cards.length, 4)}, 1fr)`,
        },
      }}
    >
      {cards.map((c) => (
        <StatCard
          key={c.key}
          label={c.label}
          value={c.value}
          subtitle={c.subtitle}
          icon={c.icon}
          tone={c.tone}
          href={c.href}
          loading={loading}
        />
      ))}
    </Box>
  );
}
