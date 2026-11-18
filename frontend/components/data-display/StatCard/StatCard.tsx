'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { SvgIconComponent } from '@mui/icons-material';
import Card from '@/components/ui/Card/Card';
import { toneOf, type Tone } from '@/lib/ui-colors';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: SvgIconComponent;
  tone?: Tone;
  compact?: boolean; // tenants page style (icon left, value top)
  labelFirst?: boolean; // plans page style (icon left, label top)
}

export default function StatCard({ label, value, icon: Icon, tone = 'indigo', compact = false, labelFirst = false }: StatCardProps) {
  const iconBox = (size: number, iconSize: number) => (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: '12px',
        bgcolor: (t) => toneOf(t, tone).bg,
        color: (t) => toneOf(t, tone).fg,
      }}
    >
      <Icon sx={{ fontSize: iconSize }} />
    </Box>
  );

  if (labelFirst) {
    return (
      <Card sx={{ px: 3, py: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
        {iconBox(46, 22)}
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, letterSpacing: 0.8, textTransform: 'uppercase', color: 'text.secondary' }}>
            {label}
          </Typography>
          <Typography noWrap sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.25 }}>
            {value}
          </Typography>
        </Box>
      </Card>
    );
  }

  if (compact) {
    return (
      <Card sx={{ px: 2.5, py: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
        {iconBox(42, 22)}
        <Box>
          <Typography sx={{ fontSize: 26, fontWeight: 700, lineHeight: 1.15 }}>{value}</Typography>
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{label}</Typography>
        </Box>
      </Card>
    );
  }

  return (
    <Card sx={{ p: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
      <Box>
        <Typography sx={{ fontSize: 15, color: 'text.secondary' }}>{label}</Typography>
        <Typography sx={{ mt: 0.5, fontSize: 36, fontWeight: 700, lineHeight: 1.2 }}>{value}</Typography>
      </Box>
      {iconBox(54, 26)}
    </Card>
  );
}