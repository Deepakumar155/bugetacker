'use client';

import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import type { DashboardNamedMetric, DashboardStateMetric } from '../types/dashboard.types';

interface DefectDistributionCardProps {
  byState: DashboardStateMetric[];
  byPriority: DashboardNamedMetric[];
  bySeverity: DashboardNamedMetric[];
  loading: boolean;
}

type DistTab = 'status' | 'priority' | 'severity';

export default function DefectDistributionCard({
  byState,
  byPriority,
  bySeverity,
  loading,
}: DefectDistributionCardProps) {
  const [tab, setTab] = useState<DistTab>('status');

  const items = useMemo(() => {
    if (tab === 'priority') return byPriority;
    if (tab === 'severity') return bySeverity;
    return byState.map((s) => ({ name: s.state, count: s.count, color: s.color }));
  }, [tab, byState, byPriority, bySeverity]);

  const total = useMemo(() => items.reduce((acc, i) => acc + i.count, 0), [items]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total === 0) return [];
    let offset = 0;
    return items.map((item) => {
      const length = (item.count / total) * circumference;
      const seg = { ...item, length, offset };
      offset += length;
      return seg;
    });
  }, [items, total, circumference]);

  return (
    <Card sx={{ p: 3.5, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: 18, fontWeight: 700 }}>Defect Breakdown</Typography>
        <Tabs
          value={tab}
          onChange={(_, v: DistTab) => setTab(v)}
          sx={{
            minHeight: 32,
            '& .MuiTab-root': { minHeight: 32, py: 0.5, px: 1.25, fontSize: 12.5, textTransform: 'none' },
          }}
        >
          <Tab value="status" label="Status" />
          <Tab value="priority" label="Priority" />
          <Tab value="severity" label="Severity" />
        </Tabs>
      </Box>

      {loading ? (
        <Skeleton variant="rounded" height={210} sx={{ borderRadius: '12px' }} />
      ) : total === 0 ? (
        <Box sx={{ flex: 1, minHeight: 190, display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
          <Typography sx={{ fontSize: 14 }}>No {tab} records in this window.</Typography>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '140px 1fr' }, gap: 3, alignItems: 'center', flex: 1 }}>
          <Box sx={{ position: 'relative', width: 136, height: 136, mx: 'auto' }}>
            <Box component="svg" viewBox="0 0 136 136" sx={{ width: 136, height: 136, transform: 'rotate(-90deg)' }}>
              <circle
                cx={68}
                cy={68}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeOpacity={0.08}
                strokeWidth={16}
              />
              {segments.map((seg) => (
                <circle
                  key={seg.name}
                  cx={68}
                  cy={68}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={16}
                  strokeDasharray={`${seg.length} ${circumference}`}
                  strokeDashoffset={-seg.offset}
                />
              ))}
            </Box>
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>{total}</Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.35 }}>Total</Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'grid', gap: 1.4 }}>
            {items.slice(0, 5).map((item) => {
              const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
              return (
                <Box key={item.name}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.4 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: item.color }} />
                      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{item.name}</Typography>
                    </Box>
                    <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 600 }}>
                      {item.count} ({pct}%)
                    </Typography>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={pct}
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      bgcolor: alpha(item.color, 0.14),
                      '& .MuiLinearProgress-bar': { bgcolor: item.color, borderRadius: 3 },
                    }}
                  />
                </Box>
              );
            })}
          </Box>
        </Box>
      )}
    </Card>
  );
}
