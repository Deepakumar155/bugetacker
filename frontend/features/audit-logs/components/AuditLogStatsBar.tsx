'use client';

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { AuditLogStats } from '../types/audit-logs.types';

interface Props {
  stats?: AuditLogStats;
  loading?: boolean;
}

export default function AuditLogStatsBar({ stats, loading }: Props) {
  const cards = [
    { label: 'Total Events', value: stats?.total_events ?? 0, accent: 'primary.main' },
    { label: 'Events Today (UTC)', value: stats?.today_events ?? 0, accent: 'info.main' },
    { label: 'Critical Events', value: stats?.critical_events ?? 0, accent: 'error.main' },
    { label: 'Failed Events', value: stats?.failed_events ?? 0, accent: 'warning.main' },
  ];

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
        gap: 2,
      }}
    >
      {cards.map((card) => (
        <Paper
          key={card.label}
          variant="outlined"
          sx={{ p: 2, borderRadius: 2.5, display: 'grid', gap: 0.5 }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
            {card.label}
          </Typography>
          {loading ? (
            <Skeleton width={64} height={36} />
          ) : (
            <Typography variant="h5" sx={{ fontWeight: 700, color: card.accent }}>
              {card.value.toLocaleString()}
            </Typography>
          )}
        </Paper>
      ))}
    </Box>
  );
}
