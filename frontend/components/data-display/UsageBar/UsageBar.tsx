'use client';

import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import Card from '@/components/ui/Card/Card';

interface UsageBarProps {
  label: string;
  used: number;
  max: number;
}

export default function UsageBar({ label, used, max }: UsageBarProps) {
  const percent = max > 0 ? Math.min(Math.round((used / max) * 100), 100) : 0;
  const color = percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'primary';

  return (
    <Card sx={{ px: 2.5, py: 2 }}>
      <Box sx={{ mb: 1, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{label}</Typography>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          <Box component="span" sx={{ color: 'text.primary', fontWeight: 700, fontSize: 18 }}>
            {used}
          </Box>{' '}
          / {max}
        </Typography>
      </Box>
      <LinearProgress variant="determinate" value={percent} color={color} sx={{ height: 6, borderRadius: 3 }} />
    </Card>
  );
}