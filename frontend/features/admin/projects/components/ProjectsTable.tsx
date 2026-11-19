'use client';

import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Badge from '@/components/ui/Badge/Badge';
import DataTable, { type Column } from '@/components/data-display/DataTable/DataTable';
import { formatDate } from '@/lib/utils';
import type { Project, ProjectStatus } from '../types/projects.types';

const STATUS: Record<ProjectStatus, { label: string; tone: 'green' | 'amber' | 'blue' }> = {
  active: { label: 'Active', tone: 'green' },
  on_hold: { label: 'On Hold', tone: 'amber' },
  completed: { label: 'Completed', tone: 'blue' },
};

interface ProjectsTableProps {
  projects: Project[];
  loading: boolean;
}

export default function ProjectsTable({ projects, loading }: ProjectsTableProps) {
  const columns = useMemo<Column<Project>[]>(
    () => [
      {
        key: 'project',
        header: 'Project',
        width: '26%',
        render: (p) => (
          <Box>
            <Typography noWrap sx={{ maxWidth: 260, fontSize: 14, fontWeight: 600 }}>
              {p.name}
            </Typography>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', fontFamily: 'monospace' }}>{p.key}</Typography>
          </Box>
        ),
      },
      {
        key: 'description',
        header: 'Description',
        render: (p) => (
          <Typography noWrap title={p.description} sx={{ maxWidth: 320, fontSize: 14, color: 'text.secondary' }}>
            {p.description || '-'}
          </Typography>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (p) => <Badge label={STATUS[p.status].label} tone={STATUS[p.status].tone} dot />,
      },
      { key: 'members', header: 'Members', render: (p) => <Typography sx={{ fontSize: 14 }}>{p.membersCount}</Typography> },
      { key: 'created', header: 'Created', render: (p) => <Typography sx={{ fontSize: 14 }}>{formatDate(p.createdAt)}</Typography> },
    ],
    [],
  );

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