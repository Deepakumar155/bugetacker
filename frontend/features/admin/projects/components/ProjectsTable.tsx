'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { formatDate } from '@/lib/utils';
import type { Project, ProjectStatus } from '../types/projects.types';

const STATUS: Record<ProjectStatus, { label: string; tone: 'green' | 'amber' | 'blue' }> = {
  active: { label: 'Active', tone: 'green' },
  on_hold: { label: 'On Hold', tone: 'amber' },
  completed: { label: 'Completed', tone: 'blue' },
};

function isWaterfallProject(methodologyName?: string): boolean {
  const lower = (methodologyName ?? '').toLowerCase();
  return lower.includes('waterfall') || lower.includes('milestone') || lower.includes('phase');
}

interface ProjectsTableProps {
  projects: Project[];
  loading: boolean;
  onSelectProject?: (p: Project) => void;
  onEditProject?: (p: Project) => void;
  onDeleteProject?: (p: Project) => void;
  showBugsCount?: boolean;
  showTestsCount?: boolean;
}

export default function ProjectsTable({
  projects,
  loading,
  onSelectProject,
  onEditProject,
  onDeleteProject,
  showBugsCount = true,
  showTestsCount = true,
}: ProjectsTableProps) {
  const columns = useMemo<Column<Project>[]>(() => {
    const baseCols: Column<Project>[] = [
      {
        key: 'project',
        header: 'Project',
        width: '26%',
        render: (p) => (
          <Box
            onClick={() => onSelectProject?.(p)}
            sx={{ cursor: onSelectProject ? 'pointer' : 'default', '&:hover': onSelectProject ? { opacity: 0.8 } : {} }}
          >
            <Typography noWrap sx={{ maxWidth: 260, fontSize: 14, fontWeight: 600, color: onSelectProject ? 'primary.main' : 'inherit' }}>
              {p.name}
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', fontFamily: 'monospace' }}>{p.key}</Typography>
          </Box>
        ),
      },
      {
        key: 'methodology',
        header: 'Methodology',
        width: '14%',
        render: (p) => (
          <Chip
            label={p.methodology_name || 'Agile'}
            size="small"
            variant="outlined"
            color={isWaterfallProject(p.methodology_name) ? 'secondary' : 'primary'}
            sx={{ fontSize: 11, height: 22 }}
          />
        ),
      },
      {
        key: 'description',
        header: 'Description',
        render: (p) => (
          <Typography noWrap title={p.description} sx={{ maxWidth: 240, fontSize: 13, color: 'text.secondary' }}>
            {p.description || '-'}
          </Typography>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (p) => (
          <Badge
            label={p.status_name || (STATUS[p.status]?.label ?? 'Active')}
            tone={STATUS[p.status]?.tone ?? 'green'}
            dot
          />
        ),
      },
    ];

    if (showBugsCount || showTestsCount) {
      baseCols.push({
        key: 'connected_work',
        header: 'Connected Work',
        render: (p) => (
          <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
            {showBugsCount && (
              <Chip
                label={`${p.bugs_count ?? 0} Bugs`}
                size="small"
                color={p.bugs_count ? 'error' : 'default'}
                variant={p.bugs_count ? 'filled' : 'outlined'}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectProject?.(p);
                }}
                sx={{ fontSize: 11, height: 22, cursor: 'pointer', fontWeight: 500 }}
              />
            )}
            {showTestsCount && (
              <Chip
                label={`${p.test_cases_count ?? 0} Tests`}
                size="small"
                color={p.test_cases_count ? 'primary' : 'default'}
                variant={p.test_cases_count ? 'filled' : 'outlined'}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectProject?.(p);
                }}
                sx={{ fontSize: 11, height: 22, cursor: 'pointer', fontWeight: 500 }}
              />
            )}
          </Box>
        ),
      });
    }

    baseCols.push(
      { key: 'members', header: 'Members', render: (p) => <Typography sx={{ fontSize: 13 }}>{p.membersCount}</Typography> },
      { key: 'created', header: 'Created', render: (p) => <Typography sx={{ fontSize: 13 }}>{formatDate(p.createdAt)}</Typography> },
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (p) => (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
            {onEditProject && (
              <Tooltip title="Edit Project">
                <IconButton
                  size="small"
                  aria-label={`Edit ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditProject(p);
                  }}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {onDeleteProject && (
              <Tooltip title="Delete Project">
                <IconButton
                  size="small"
                  color="error"
                  aria-label={`Delete ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteProject(p);
                  }}
                >
                  <DeleteOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            <Button
              size="small"
              variant="outlined"
              onClick={() => onSelectProject?.(p)}
              sx={{ fontSize: 11, py: 0.25, px: 1, minWidth: 'auto', textTransform: 'none' }}
            >
              {isWaterfallProject(p.methodology_name) ? 'Details & Milestones' : 'Details & Sprints'}
            </Button>
          </Box>
        ),
      },
    );

    return baseCols;
  }, [onSelectProject, onEditProject, onDeleteProject, showBugsCount, showTestsCount]);

  return (
    <DataTable
      columns={columns}
      rows={projects}
      getRowId={(p) => p.id}
      loading={loading}
      emptyTitle="No projects yet"
      emptyDescription="Create your first project to start tracking bugs."
    />
  );
}