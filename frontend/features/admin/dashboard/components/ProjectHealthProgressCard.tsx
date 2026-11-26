'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import { alpha } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import { tenantRoute } from '@/lib/tenant-path';
import { overlay } from '@/lib/ui-colors';
import type { DashboardProjectHealthItem } from '../types/dashboard.types';

interface ProjectHealthProgressCardProps {
  projects: DashboardProjectHealthItem[];
  slug: string;
  loading: boolean;
}

export default function ProjectHealthProgressCard({
  projects,
  slug,
  loading,
}: ProjectHealthProgressCardProps) {
  return (
    <Card sx={{ p: 3.5, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Project Health & Delivery</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.35 }}>
            Resolution score, active backlog, and QA pass rate per project
          </Typography>
        </Box>
        <Box
          component={Link}
          href={tenantRoute(slug, 'projects')}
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
          View all <ArrowForwardIcon sx={{ fontSize: 15 }} />
        </Box>
      </Box>

      {loading ? (
        <Box sx={{ display: 'grid', gap: 1.75 }}>
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} variant="rounded" height={72} sx={{ borderRadius: '12px' }} />
          ))}
        </Box>
      ) : projects.length === 0 ? (
        <Box sx={{ flex: 1, minHeight: 180, display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
          <Box sx={{ textAlign: 'center' }}>
            <FolderOpenOutlinedIcon sx={{ fontSize: 34, opacity: 0.45, mb: 0.75 }} />
            <Typography sx={{ fontSize: 14 }}>No accessible active projects yet.</Typography>
          </Box>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.75 }}>
          {projects.map((p) => {
            const scoreColor =
              p.health_score >= 75 ? '#10B981' : p.health_score >= 45 ? '#F59E0B' : '#EF4444';
            return (
              <Box
                key={p.project_id}
                component={Link}
                href={tenantRoute(slug, `projects/${p.project_id}`)}
                sx={{
                  display: 'grid',
                  gap: 1.25,
                  p: 2,
                  borderRadius: '12px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: (t) => overlay(t, 0.025),
                  textDecoration: 'none',
                  color: 'inherit',
                  transition: 'border-color 150ms ease, background-color 150ms ease',
                  '&:hover': {
                    borderColor: 'primary.main',
                    bgcolor: (t) => overlay(t, 0.05),
                  },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                    {p.project_code && (
                      <Chip
                        label={p.project_code}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: 11,
                          fontWeight: 700,
                          bgcolor: alpha('#6366F1', 0.16),
                          color: (t) => t.palette.accent,
                        }}
                      />
                    )}
                    <Typography noWrap sx={{ fontSize: 15, fontWeight: 600 }}>
                      {p.project_name}
                    </Typography>
                  </Box>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    {p.pass_rate !== null && p.pass_rate !== undefined && (
                      <Chip
                        label={`QA ${p.pass_rate}%`}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: 11,
                          fontWeight: 600,
                          bgcolor: alpha('#0EA5E9', 0.15),
                          color: '#38BDF8',
                        }}
                      />
                    )}
                    <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: scoreColor }}>
                      {Math.round(p.health_score)}% health
                    </Typography>
                  </Box>
                </Box>

                <LinearProgress
                  variant="determinate"
                  value={p.health_score}
                  sx={{
                    height: 7,
                    borderRadius: 4,
                    bgcolor: alpha(scoreColor, 0.14),
                    '& .MuiLinearProgress-bar': { bgcolor: scoreColor, borderRadius: 4 },
                  }}
                />

                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, color: 'text.secondary' }}>
                  <span>
                    {p.open_issues} open · {p.closed_issues} resolved ({p.total_issues} total)
                  </span>
                  <span>
                    {p.test_runs_count} runs · {p.logged_hours} hrs
                  </span>
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Card>
  );
}
