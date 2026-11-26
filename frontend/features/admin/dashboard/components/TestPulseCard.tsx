'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import { alpha } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import { tenantRoute } from '@/lib/tenant-path';
import { overlay } from '@/lib/ui-colors';
import type { DashboardKpis, DashboardTestRunItem } from '../types/dashboard.types';

interface TestPulseCardProps {
  kpis?: DashboardKpis;
  runs: DashboardTestRunItem[];
  slug: string;
  loading: boolean;
}

export default function TestPulseCard({ kpis, runs, slug, loading }: TestPulseCardProps) {
  const passRate = kpis?.test_pass_rate ?? 0;
  const passed = kpis?.passed_executions ?? 0;
  const failed = kpis?.failed_executions ?? 0;
  const blocked = kpis?.blocked_executions ?? 0;
  const totalExecs = kpis?.test_executions ?? 0;

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (passRate / 100) * ringCircumference;

  return (
    <Card sx={{ p: 3.5, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}>
        <Box>
          <Typography sx={{ fontSize: 18, fontWeight: 700 }}>QA Execution Pulse</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.35 }}>
            Pass rate & recent test campaigns
          </Typography>
        </Box>
        <Box
          component={Link}
          href={tenantRoute(slug, 'test-management')}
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
          Test hub <ArrowForwardIcon sx={{ fontSize: 15 }} />
        </Box>
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={240} sx={{ borderRadius: '12px' }} />
      ) : (
        <Box sx={{ display: 'grid', gap: 2.5, flex: 1 }}>
          <Box
            sx={{
              p: 2,
              borderRadius: '14px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: (t) => overlay(t, 0.03),
              display: 'flex',
              alignItems: 'center',
              gap: 2.5,
            }}
          >
            <Box sx={{ position: 'relative', width: 92, height: 92, flexShrink: 0 }}>
              <Box component="svg" viewBox="0 0 92 92" sx={{ width: 92, height: 92, transform: 'rotate(-90deg)' }}>
                <circle
                  cx={46}
                  cy={46}
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity={0.1}
                  strokeWidth={10}
                />
                <circle
                  cx={46}
                  cy={46}
                  r={ringRadius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </Box>
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <Typography sx={{ fontSize: 17, fontWeight: 700 }}>{passRate}%</Typography>
              </Box>
            </Box>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                {totalExecs} Total Executions
              </Typography>
              <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mb: 1.25 }}>
                Across {kpis?.total_test_runs ?? 0} test runs
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Chip
                  label={`${passed} Passed`}
                  size="small"
                  sx={{ height: 22, fontSize: 11, fontWeight: 600, bgcolor: alpha('#10B981', 0.16), color: '#10B981' }}
                />
                <Chip
                  label={`${failed} Failed`}
                  size="small"
                  sx={{ height: 22, fontSize: 11, fontWeight: 600, bgcolor: alpha('#EF4444', 0.16), color: '#EF4444' }}
                />
                {blocked > 0 && (
                  <Chip
                    label={`${blocked} Blocked`}
                    size="small"
                    sx={{ height: 22, fontSize: 11, fontWeight: 600, bgcolor: alpha('#F59E0B', 0.16), color: '#F59E0B' }}
                  />
                )}
              </Box>
            </Box>
          </Box>

          {runs.length === 0 ? (
            <Box sx={{ py: 3, display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
              <Box sx={{ textAlign: 'center' }}>
                <ScienceOutlinedIcon sx={{ fontSize: 30, opacity: 0.45, mb: 0.5 }} />
                <Typography sx={{ fontSize: 13.5 }}>No test runs recorded in this window.</Typography>
              </Box>
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.4 }}>
              {runs.map((r) => (
                <Box key={r.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.5 }}>
                    <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>
                      <Box component="span" sx={{ color: 'text.secondary', mr: 0.75, fontSize: 12 }}>
                        {r.run_key}
                      </Box>
                      {r.name}
                    </Typography>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: r.failed > 0 ? '#F59E0B' : '#10B981', flexShrink: 0 }}>
                      {r.pass_rate}%
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={r.pass_rate}
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      bgcolor: alpha('#10B981', 0.14),
                      '& .MuiLinearProgress-bar': {
                        bgcolor: r.failed > 0 ? '#F59E0B' : '#10B981',
                        borderRadius: 3,
                      },
                    }}
                  />
                </Box>
              ))}
            </Box>
          )}
        </Box>
      )}
    </Card>
  );
}
