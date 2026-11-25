'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import type { Project, ProjectStatus } from '../types/projects.types';
import {
  MethodologyPill,
  PriorityPill,
  StatusPill,
  formatShortDate,
} from '../utils/project-ui';

const STATUS_FALLBACK: Record<ProjectStatus, string> = {
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
};

interface ProjectsTableProps {
  projects: Project[];
  loading: boolean;
  startIndex?: number;
  onSelectProject?: (p: Project) => void;
  onEditProject?: (p: Project) => void;
  onDeleteProject?: (p: Project) => void;
}

export default function ProjectsTable({
  projects,
  loading,
  startIndex = 1,
  onSelectProject,
  onEditProject,
  onDeleteProject,
}: ProjectsTableProps) {
  const indexedRows = useMemo(
    () => projects.map((p, idx) => ({ ...p, _rowNum: startIndex + idx })),
    [projects, startIndex],
  );

  const columns = useMemo<Column<Project & { _rowNum: number }>[]>(
    () => [
      {
        key: 'rowNum',
        header: '#',
        width: 48,
        render: (p) => (
          <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 500 }}>
            {p._rowNum}
          </Typography>
        ),
      },
      {
        key: 'code',
        header: 'Project Code',
        width: 120,
        render: (p) => (
          <Typography sx={{ fontSize: 13, fontWeight: 600, fontFamily: 'monospace' }}>
            {p.key || '—'}
          </Typography>
        ),
      },
      {
        key: 'name',
        header: 'Project Name',
        render: (p) => (
          <Box
            onClick={() => onSelectProject?.(p)}
            sx={{
              cursor: onSelectProject ? 'pointer' : 'default',
              '&:hover': onSelectProject ? { textDecoration: 'underline', color: 'primary.main' } : {},
            }}
          >
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, maxWidth: 230 }} noWrap title={p.name}>
              {p.name}
            </Typography>
          </Box>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        width: 110,
        render: (p) => (
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {p.project_type_name || '—'}
          </Typography>
        ),
      },
      {
        key: 'methodology',
        header: 'Methodology',
        width: 145,
        render: (p) => <MethodologyPill name={p.methodology_name} />,
      },
      {
        key: 'priority',
        header: 'Priority',
        width: 115,
        render: (p) => <PriorityPill name={p.priority_name} />,
      },
      {
        key: 'status',
        header: 'Status',
        width: 135,
        render: (p) => (
          <StatusPill
            name={p.status_name}
            fallback={STATUS_FALLBACK[p.status] ?? 'Active'}
          />
        ),
      },
      {
        key: 'startDate',
        header: 'Start Date',
        width: 120,
        render: (p) => (
          <Typography sx={{ fontSize: 13, color: 'text.secondary', whiteSpace: 'nowrap' }}>
            {formatShortDate(p.start_date)}
          </Typography>
        ),
      },
      {
        key: 'endDate',
        header: 'End Date',
        width: 120,
        render: (p) => (
          <Typography sx={{ fontSize: 13, color: 'text.secondary', whiteSpace: 'nowrap' }}>
            {formatShortDate(p.end_date)}
          </Typography>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        width: 120,
        render: (p) => (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
            {onSelectProject && (
              <Tooltip title="View Project">
                <IconButton
                  size="small"
                  aria-label={`View ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectProject(p);
                  }}
                >
                  <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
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
                  <EditOutlinedIcon sx={{ fontSize: 18 }} />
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
                  <DeleteOutlinedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        ),
      },
    ],
    [onSelectProject, onEditProject, onDeleteProject],
  );

  return (
    <DataTable
      columns={columns}
      rows={indexedRows}
      getRowId={(p) => p.id}
      loading={loading}
      emptyTitle="No projects found"
      emptyDescription="Create your first project or adjust filters to get started."
    />
  );
}
