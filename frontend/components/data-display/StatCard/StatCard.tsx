'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import type { SvgIconComponent } from '@mui/icons-material';
import Card from '@/components/ui/Card/Card';
import { toneOf, type Tone } from '@/lib/ui-colors';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: SvgIconComponent;
  tone?: Tone;
  subtitle?: string;
  href?: string;
  loading?: boolean;
  compact?: boolean;
  labelFirst?: boolean;
}

export default function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'indigo',
  subtitle,
  href,
  loading = false,
  compact = false,
  labelFirst = false,
}: StatCardProps) {
  const iconBox = (size: number, iconSize: number) => (
    <Box
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: '14px',
        bgcolor: (t) => toneOf(t, tone).bg,
        color: (t) => toneOf(t, tone).fg,
      }}
    >
      <Icon sx={{ fontSize: iconSize }} />
    </Box>
  );

  const linkSx = href
    ? {
        textDecoration: 'none',
        color: 'inherit',
        transition: 'transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease',
        cursor: 'pointer',
        '&:hover': {
          transform: 'translateY(-2px)',
          borderColor: (t: any) => toneOf(t, tone).fg,
        },
      }
    : {};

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

  const cardBody = (
    <Card
      sx={{
        p: 3,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 2,
        height: '100%',
        ...linkSx,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: 'text.secondary' }}>
          {label}
        </Typography>
        {loading ? (
          <Skeleton variant="text" width={76} height={44} sx={{ mt: 0.5 }} />
        ) : (
          <Typography sx={{ mt: 0.75, fontSize: 34, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            {value}
          </Typography>
        )}
        {subtitle && (
          loading ? (
            <Skeleton variant="text" width={120} height={20} sx={{ mt: 0.5 }} />
          ) : (
            <Typography noWrap sx={{ mt: 1, fontSize: 12.5, color: 'text.secondary' }}>
              {subtitle}
            </Typography>
          )
        )}
      </Box>
      {iconBox(52, 25)}
    </Card>
  );

  if (href) {
    return (
      <Box component={Link} href={href} sx={{ textDecoration: 'none', color: 'inherit', display: 'block', height: '100%' }}>
        {cardBody}
      </Box>
    );
  }

  return cardBody;
}
