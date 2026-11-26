'use client';

import type { ReactNode } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { formatINR } from '@/lib/utils';
import type { Project } from '../../types/projects.types';
import {
  calcDurationDays,
  formatShortDate,
  HealthPill,
  MethodologyPill,
  SectionCard,
  StatusPill,
} from '../../utils/project-ui';

interface ProjectBudgetTabProps {
  project: Project;
  onEditProject: () => void;
  canManage?: boolean;
}

function BudgetRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        py: 0.5,
      }}
    >
      <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>{label}</Typography>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{value}</Typography>
      ) : (
        value
      )}
    </Box>
  );
}

export default function ProjectBudgetTab({ project, onEditProject, canManage = false }: ProjectBudgetTabProps) {
  const formattedBudget =
    project.budget !== null && project.budget !== undefined && !Number.isNaN(Number(project.budget))
      ? formatINR(Number(project.budget))
      : 'Not Set';

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
        gap: 2.5,
      }}
    >
      <SectionCard
        title="Budget & Billing"
        action={
          canManage ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={onEditProject}
              sx={{ textTransform: 'none', borderRadius: '8px' }}
            >
              Edit Project
            </Button>
          ) : undefined
        }
      >
        <Stack spacing={1.5}>
          <BudgetRow label="Allocated Budget" value={formattedBudget} />
          <BudgetRow label="Billing Type" value={project.billing_type || 'Not Set'} />
          <BudgetRow
            label="Health Status"
            value={project.health_status ? <HealthPill name={project.health_status} /> : '—'}
          />
          <BudgetRow
            label="Project Status"
            value={<StatusPill name={project.status_name} fallback={project.status} />}
          />
        </Stack>
      </SectionCard>

      <SectionCard title="Timeline & Ownership">
        <Stack spacing={1.5}>
          <BudgetRow label="Start Date" value={formatShortDate(project.start_date)} />
          <BudgetRow label="End Date" value={formatShortDate(project.end_date)} />
          <BudgetRow label="Duration" value={calcDurationDays(project.start_date, project.end_date)} />
          <BudgetRow label="Project Owner" value={project.project_owner_name || '—'} />
          <BudgetRow label="Project Type" value={project.project_type_name || '—'} />
          <BudgetRow
            label="Methodology"
            value={<MethodologyPill name={project.methodology_name} />}
          />
        </Stack>
      </SectionCard>
    </Box>
  );
}
