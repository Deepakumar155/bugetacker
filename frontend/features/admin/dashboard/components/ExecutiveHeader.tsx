'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import { alpha } from '@mui/material/styles';
import { tenantRoute } from '@/lib/tenant-path';
import type { DashboardProjectOption } from '../types/dashboard.types';

interface ExecutiveHeaderProps {
  firstName?: string;
  tenantName?: string;
  roleLabel: string;
  isAdmin: boolean;
  slug: string;
  projects: DashboardProjectOption[];
  selectedProjectId: string;
  onProjectChange: (projectId: string) => void;
  days: number;
  onDaysChange: (days: number) => void;
  onRefresh: () => void;
  isFetching?: boolean;
  canCreateIssue: boolean;
  canCreateProject: boolean;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function ExecutiveHeader({
  firstName,
  tenantName,
  roleLabel,
  isAdmin,
  slug,
  projects,
  selectedProjectId,
  onProjectChange,
  days,
  onDaysChange,
  onRefresh,
  isFetching = false,
  canCreateIssue,
  canCreateProject,
}: ExecutiveHeaderProps) {
  const displayName = firstName?.trim() || (isAdmin ? 'Admin' : 'there');

  return (
    <Box
      sx={{
        mb: 4,
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        alignItems: { xs: 'stretch', lg: 'center' },
        justifyContent: 'space-between',
        gap: 2.5,
      }}
    >
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Typography component="h1" sx={{ fontSize: { xs: 24, md: 30 }, fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' }}>
            {getGreeting()}, {displayName}
          </Typography>
          <Chip
            label={isAdmin ? 'Tenant Admin' : roleLabel || 'Workspace'}
            size="small"
            sx={{
              fontWeight: 600,
              fontSize: 12,
              bgcolor: (t) => alpha(t.palette.primary.main, 0.14),
              color: 'primary.main',
            }}
          />
        </Box>
        <Typography sx={{ mt: 0.75, fontSize: 14.5, color: 'text.secondary' }}>
          {tenantName
            ? `Executive delivery, defect velocity, and QA health across ${tenantName}`
            : 'Executive delivery, defect velocity, and QA health across your workspace'}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        {projects.length > 0 && (
          <FormControl size="small" sx={{ minWidth: 185 }}>
            <Select
              value={selectedProjectId}
              onChange={(e) => onProjectChange(e.target.value)}
              displayEmpty
              aria-label="Filter dashboard by project"
              sx={{ borderRadius: '10px', fontSize: 13.5, bgcolor: 'background.paper' }}
            >
              <MenuItem value="all">All Accessible Projects</MenuItem>
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        <ToggleButtonGroup
          size="small"
          exclusive
          value={days}
          onChange={(_, val: number | null) => {
            if (val !== null) onDaysChange(val);
          }}
          aria-label="Time window"
          sx={{
            bgcolor: 'background.paper',
            borderRadius: '10px',
            '& .MuiToggleButton-root': {
              px: 1.5,
              py: 0.65,
              fontSize: 12.5,
              fontWeight: 600,
              borderRadius: '10px',
            },
          }}
        >
          <ToggleButton value={7}>7d</ToggleButton>
          <ToggleButton value={30}>30d</ToggleButton>
          <ToggleButton value={90}>90d</ToggleButton>
        </ToggleButtonGroup>

        <Tooltip title="Refresh dashboard metrics">
          <IconButton
            onClick={onRefresh}
            size="small"
            aria-label="Refresh dashboard"
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              borderRadius: '10px',
              p: 1,
            }}
          >
            <AutorenewIcon
              sx={{
                fontSize: 18,
                animation: isFetching ? 'spin 0.9s linear infinite' : 'none',
                '@keyframes spin': { '100%': { transform: 'rotate(360deg)' } },
              }}
            />
          </IconButton>
        </Tooltip>

        {canCreateProject && (
          <Button
            component={Link}
            href={tenantRoute(slug, 'projects/new')}
            variant="outlined"
            size="small"
            startIcon={<FolderOpenOutlinedIcon sx={{ fontSize: 16 }} />}
            sx={{ borderRadius: '10px', px: 1.75, py: 0.8, fontSize: 13 }}
          >
            New Project
          </Button>
        )}

        {canCreateIssue && (
          <Button
            component={Link}
            href={tenantRoute(slug, 'issues')}
            variant="contained"
            size="small"
            startIcon={<AddIcon sx={{ fontSize: 17 }} />}
            sx={{ borderRadius: '10px', px: 2, py: 0.85, fontSize: 13 }}
          >
            Report Bug
          </Button>
        )}
      </Box>
    </Box>
  );
}
