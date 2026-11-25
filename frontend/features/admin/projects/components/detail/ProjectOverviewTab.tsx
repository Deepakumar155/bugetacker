'use client';

import type { ReactNode } from 'react';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import ExtensionOutlinedIcon from '@mui/icons-material/ExtensionOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import type { Issue } from '@/features/admin/issues/types/issues.types';
import type { TestCase } from '@/features/admin/test-management/types/test-management.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import { formatRole, getInitials } from '@/lib/utils';
import type { Milestone, Project, ProjectModule, Sprint } from '../../types/projects.types';
import {
  calcDurationDays,
  formatShortDate,
  HealthPill,
  KpiStatCard,
  MethodologyPill,
  PriorityPill,
  ProgressDonut,
  SectionCard,
  StatusPill,
} from '../../utils/project-ui';

interface ProjectOverviewTabProps {
  project: Project;
  sprints: Sprint[];
  milestones: Milestone[];
  modules: ProjectModule[];
  issues: Issue[];
  testCases: TestCase[];
  members: TenantUser[];
  isWaterfall: boolean;
}

export function classifyWorkStatus(
  statusName?: string | null,
): 'completed' | 'in_progress' | 'not_started' {
  const lower = (statusName ?? '').toLowerCase();
  if (lower.includes('complete') || lower.includes('done') || lower.includes('closed')) {
    return 'completed';
  }
  if (
    lower.includes('progress') ||
    lower.includes('active') ||
    lower.includes('running') ||
    lower.includes('review') ||
    lower.includes('test')
  ) {
    return 'in_progress';
  }
  return 'not_started';
}

export function isIssueOpen(issue: Issue): boolean {
  const cat = (issue.status_category ?? '').toUpperCase();
  if (cat === 'CLOSED' || cat === 'RESOLVED' || cat === 'DONE') return false;
  const st = (issue.status_name ?? '').toLowerCase();
  return st !== 'closed' && st !== 'resolved' && st !== 'done' && st !== 'completed';
}

function calcElapsedPercent(start?: string | null, end?: string | null): number | null {
  if (!start || !end) return null;
  const s = new Date(start.length === 10 ? `${start}T00:00:00` : start).getTime();
  const e = new Date(end.length === 10 ? `${end}T23:59:59` : end).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null;
  const now = Date.now();
  if (now <= s) return 0;
  if (now >= e) return 100;
  return Math.round(((now - s) / (e - s)) * 100);
}

function toTimestamp(value?: string | null): number {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
      <Typography sx={{ fontSize: 13, color: 'text.secondary', flexShrink: 0 }}>{label}</Typography>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Typography
          sx={{
            fontSize: 13.5,
            fontWeight: 600,
            textAlign: 'right',
            fontFamily: mono ? 'monospace' : 'inherit',
          }}
        >
          {value}
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>{value}</Box>
      )}
    </Box>
  );
}

function LegendStatRow({ color, label, count }: { color: string; label: string; count: number }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{label}</Typography>
      </Box>
      <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{count}</Typography>
    </Box>
  );
}

export default function ProjectOverviewTab({
  project,
  sprints,
  milestones,
  modules,
  issues,
  testCases,
  members,
  isWaterfall,
}: ProjectOverviewTabProps) {
  const iterations = isWaterfall ? milestones : sprints;
  const openIssuesCount = issues.filter(isIssueOpen).length;
  const testCaseTotal = Math.max(testCases.length, project.test_cases_count ?? 0);

  const progressSource = modules.length > 0 ? modules : iterations;
  const progressLabel = modules.length > 0 ? 'Modules' : isWaterfall ? 'Milestones' : 'Sprints';

  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  for (const item of progressSource) {
    const bucket = classifyWorkStatus(item.status_name);
    if (bucket === 'completed') completedCount += 1;
    else if (bucket === 'in_progress') inProgressCount += 1;
    else notStartedCount += 1;
  }
  const progressTotal = completedCount + inProgressCount + notStartedCount;
  const overallPercent = progressTotal > 0 ? Math.round((completedCount / progressTotal) * 100) : 0;
  const elapsedPct = calcElapsedPercent(project.start_date, project.end_date);

  const roleMap = new Map<string, number>();
  for (const member of members) {
    const label = formatRole(member.role || 'member');
    roleMap.set(label, (roleMap.get(label) ?? 0) + 1);
  }
  const roleBreakdown = Array.from(roleMap.entries()).sort((a, b) => b[1] - a[1]);

  const recentUpdates = [
    ...sprints.map((sp) => ({
      id: `sp-${sp.id}`,
      kind: 'Sprint',
      bg: 'rgba(91, 69, 245, 0.14)',
      fg: '#5B45F5',
      title: sp.sprint_name,
      meta: `${sp.status_name || 'Planned'}${sp.created_by_name ? ` · by ${sp.created_by_name}` : ''}`,
      ts: toTimestamp(sp.created_at ?? sp.start_date),
      dateLabel: formatShortDate(sp.created_at ?? sp.start_date),
    })),
    ...milestones.map((ms) => ({
      id: `ms-${ms.id}`,
      kind: 'Milestone',
      bg: 'rgba(14, 165, 233, 0.14)',
      fg: '#0284C7',
      title: ms.milestone_name,
      meta: ms.status_name || 'Planned',
      ts: toTimestamp(ms.created_at ?? ms.planned_start_date),
      dateLabel: formatShortDate(ms.created_at ?? ms.planned_start_date),
    })),
    ...modules.map((mod) => ({
      id: `mod-${mod.id}`,
      kind: 'Module',
      bg: 'rgba(16, 185, 129, 0.14)',
      fg: '#059669',
      title: mod.module_name,
      meta: mod.sprint_name || mod.milestone_name || mod.status_name || 'Module',
      ts: toTimestamp(mod.created_at),
      dateLabel: formatShortDate(mod.created_at),
    })),
    ...issues.map((iss) => ({
      id: `iss-${iss.id}`,
      kind: iss.category === 'BUG' ? 'Bug' : 'Issue',
      bg: 'rgba(239, 68, 68, 0.14)',
      fg: '#DC2626',
      title: `${iss.issue_key ? `${iss.issue_key}: ` : ''}${iss.title}`,
      meta: iss.status_name || 'Open',
      ts: toTimestamp(iss.updated_at || iss.created_at),
      dateLabel: formatShortDate(iss.updated_at || iss.created_at),
    })),
    ...testCases.map((tc) => ({
      id: `tc-${tc.id}`,
      kind: 'Test Case',
      bg: 'rgba(245, 158, 11, 0.14)',
      fg: '#D97706',
      title: `${tc.case_key ? `${tc.case_key}: ` : ''}${tc.title}`,
      meta: tc.module_name || tc.status || 'Active',
      ts: toTimestamp(tc.updated_at || tc.created_at),
      dateLabel: formatShortDate(tc.updated_at || tc.created_at),
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 6);

  const memberCount = Math.max(members.length, project.membersCount ?? 0);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiStatCard
          icon={isWaterfall ? <LayersOutlinedIcon /> : <BoltOutlinedIcon />}
          iconBg={isWaterfall ? 'rgba(14, 165, 233, 0.14)' : 'rgba(91, 69, 245, 0.14)'}
          iconColor={isWaterfall ? '#0EA5E9' : '#5B45F5'}
          value={iterations.length}
          label={isWaterfall ? 'Total Milestones' : 'Total Sprints'}
        />
        <KpiStatCard
          icon={<ExtensionOutlinedIcon />}
          iconBg="rgba(16, 185, 129, 0.14)"
          iconColor="#10B981"
          value={modules.length}
          label="Total Modules"
        />
        <KpiStatCard
          icon={<PlaylistAddCheckOutlinedIcon />}
          iconBg="rgba(245, 158, 11, 0.14)"
          iconColor="#D97706"
          value={testCaseTotal}
          label="Total Test Cases"
        />
        <KpiStatCard
          icon={<BugReportOutlinedIcon />}
          iconBg="rgba(239, 68, 68, 0.14)"
          iconColor="#EF4444"
          value={openIssuesCount}
          label="Open Issues"
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'repeat(3, 1fr)' },
          gap: 2,
        }}
      >
        <SectionCard title="Project Details">
          <Stack spacing={1.5}>
            <DetailRow label="Project Code" value={project.project_code || project.key || '—'} mono />
            <DetailRow label="Project Type" value={project.project_type_name || '—'} />
            <DetailRow label="Methodology" value={<MethodologyPill name={project.methodology_name} />} />
            <DetailRow label="Priority" value={<PriorityPill name={project.priority_name} />} />
            <DetailRow
              label="Status"
              value={<StatusPill name={project.status_name} fallback={project.status} />}
            />
            {project.health_status && (
              <DetailRow label="Health Status" value={<HealthPill name={project.health_status} />} />
            )}
            <DetailRow
              label="Project Owner"
              value={
                project.project_owner_name ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Avatar sx={{ width: 24, height: 24, fontSize: 11, bgcolor: '#5B45F5' }}>
                      {getInitials(project.project_owner_name)}
                    </Avatar>
                    <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                      {project.project_owner_name}
                    </Typography>
                  </Box>
                ) : (
                  '—'
                )
              }
            />
          </Stack>
        </SectionCard>

        <SectionCard
          title="Project Progress"
          action={
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              Based on {progressLabel}
            </Typography>
          }
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
            <ProgressDonut percent={overallPercent} label="Overall Progress" size={136} />
            <Stack spacing={1.35} sx={{ flex: 1, minWidth: 140 }}>
              <LegendStatRow color="#10B981" label="Completed" count={completedCount} />
              <LegendStatRow color="#3B82F6" label="In Progress" count={inProgressCount} />
              <LegendStatRow color="#94A3B8" label="Not Started" count={notStartedCount} />
              <Box sx={{ pt: 0.75, borderTop: '1px solid', borderColor: 'divider' }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {openIssuesCount} open of {issues.length} issue{issues.length === 1 ? '' : 's'}
                </Typography>
              </Box>
            </Stack>
          </Box>
        </SectionCard>

        <SectionCard title="Project Timeline">
          <Stack spacing={1.5}>
            <DetailRow label="Start Date" value={formatShortDate(project.start_date)} />
            <DetailRow label="End Date" value={formatShortDate(project.end_date)} />
            <DetailRow label="Duration" value={calcDurationDays(project.start_date, project.end_date)} />
            <DetailRow label="Created On" value={formatShortDate(project.createdAt)} />

            {elapsedPct !== null && (
              <Box sx={{ pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.75 }}>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Schedule Elapsed</Typography>
                  <Typography sx={{ fontSize: 12, fontWeight: 600 }}>{elapsedPct}%</Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={elapsedPct}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    bgcolor: 'rgba(148, 163, 184, 0.2)',
                    '& .MuiLinearProgress-bar': { bgcolor: '#5B45F5', borderRadius: 4 },
                  }}
                />
              </Box>
            )}
          </Stack>
        </SectionCard>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
          gap: 2,
        }}
      >
        <SectionCard
          title="Team Summary"
          action={
            <Chip
              size="small"
              label={`${memberCount} Member${memberCount === 1 ? '' : 's'}`}
              sx={{ fontWeight: 600, fontSize: 12, bgcolor: 'rgba(91, 69, 245, 0.12)', color: '#5B45F5' }}
            />
          }
        >
          {members.length === 0 ? (
            <Typography sx={{ fontSize: 13.5, color: 'text.secondary', py: 2 }}>
              No individual team members assigned yet.
            </Typography>
          ) : (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {roleBreakdown.map(([roleName, count]) => (
                  <Chip
                    key={roleName}
                    size="small"
                    label={`${roleName}: ${count}`}
                    variant="outlined"
                    sx={{ fontWeight: 500, fontSize: 12 }}
                  />
                ))}
                {(project.teams?.length ?? 0) > 0 && (
                  <Chip
                    size="small"
                    label={`Team Groups: ${project.teams?.length ?? 0}`}
                    variant="outlined"
                    sx={{ fontWeight: 500, fontSize: 12, borderColor: '#5B45F5', color: '#5B45F5' }}
                  />
                )}
              </Stack>

              <Stack spacing={1}>
                {members.slice(0, 5).map((member) => (
                  <Box
                    key={member.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.5,
                      py: 0.75,
                      px: 1.25,
                      borderRadius: '10px',
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                      <Avatar sx={{ width: 30, height: 30, fontSize: 12, bgcolor: '#5B45F5' }}>
                        {getInitials(member.name || member.email)}
                      </Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 13.5, fontWeight: 600 }} noWrap>
                          {member.name}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>
                          {member.email}
                        </Typography>
                      </Box>
                    </Box>
                    <Chip size="small" label={formatRole(member.role)} sx={{ fontSize: 11.5 }} />
                  </Box>
                ))}
                {members.length > 5 && (
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', pl: 0.5 }}>
                    +{members.length - 5} more assigned member{members.length - 5 === 1 ? '' : 's'}
                  </Typography>
                )}
              </Stack>
            </Stack>
          )}
        </SectionCard>

        <SectionCard title="Recent Updates">
          {recentUpdates.length === 0 ? (
            <Typography sx={{ fontSize: 13.5, color: 'text.secondary', py: 2 }}>
              No sprints, modules, test cases, or issues recorded yet.
            </Typography>
          ) : (
            <Stack spacing={1.25}>
              {recentUpdates.map((item) => (
                <Box
                  key={item.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    py: 0.9,
                    px: 1.25,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    <Chip
                      size="small"
                      label={item.kind}
                      sx={{
                        height: 22,
                        fontSize: 11,
                        fontWeight: 600,
                        bgcolor: item.bg,
                        color: item.fg,
                        flexShrink: 0,
                      }}
                    />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 600 }} noWrap>
                        {item.title}
                      </Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>
                        {item.meta}
                      </Typography>
                    </Box>
                  </Box>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', flexShrink: 0 }}>
                    {item.dateLabel}
                  </Typography>
                </Box>
              ))}
            </Stack>
          )}
        </SectionCard>
      </Box>
    </Box>
  );
}
