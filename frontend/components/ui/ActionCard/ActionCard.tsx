'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import type { SvgIconComponent } from '@mui/icons-material';
import Card from '@/components/ui/Card/Card';
import { overlay, toneOf, type Tone } from '@/lib/ui-colors';

interface ActionCardProps {
  title: string;
  description: string;
  href: string;
  icon: SvgIconComponent;
  tone?: Tone;
}

export default function ActionCard({ title, description, href, icon: Icon, tone = 'indigo' }: ActionCardProps) {
  return (
    <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
      <Card
        sx={{
          p: 3,
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          transition: 'border-color .15s ease, background-color .15s ease',
          '&:hover': {
            borderColor: (t) => alpha(t.palette.accent, 0.5),
            bgcolor: (t) => overlay(t, 0.03),
          },
        }}
      >
        <Box
          sx={{
            width: 54,
            height: 54,
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            borderRadius: '12px',
            bgcolor: (t) => toneOf(t, tone).bg,
            color: (t) => toneOf(t, tone).fg,
          }}
        >
          <Icon sx={{ fontSize: 26 }} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 17, fontWeight: 600 }}>{title}</Typography>
          <Typography sx={{ fontSize: 15, color: 'text.secondary' }}>{description}</Typography>
        </Box>
        <ArrowForwardOutlinedIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
      </Card>
    </Link>
  );
}