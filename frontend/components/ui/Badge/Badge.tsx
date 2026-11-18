'use client';

import Box from '@mui/material/Box';

type BadgeTone = 'green' | 'red' | 'purple' | 'amber' | 'blue' | 'gray';

const COLORS = {
  dark: {
    green: { fg: '#34D399', bg: 'rgba(16,185,129,0.18)' },
    red: { fg: '#F87171', bg: 'rgba(239,68,68,0.18)' },
    purple: { fg: '#D8B4FE', bg: 'rgba(168,85,247,0.22)' },
    amber: { fg: '#FBBF24', bg: 'rgba(245,158,11,0.18)' },
    blue: { fg: '#7DD3FC', bg: 'rgba(14,165,233,0.20)' },
    gray: { fg: '#CBD5E1', bg: 'rgba(148,163,184,0.18)' },
  },
  light: {
    green: { fg: '#047857', bg: 'rgba(16,185,129,0.15)' },
    red: { fg: '#B91C1C', bg: 'rgba(239,68,68,0.12)' },
    purple: { fg: '#7E22CE', bg: 'rgba(168,85,247,0.14)' },
    amber: { fg: '#B45309', bg: 'rgba(245,158,11,0.18)' },
    blue: { fg: '#0369A1', bg: 'rgba(14,165,233,0.15)' },
    gray: { fg: '#475569', bg: 'rgba(100,116,139,0.15)' },
  },
} as const;

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
}

export default function Badge({ label, tone = 'gray', dot = false }: BadgeProps) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.25,
        borderRadius: '999px',
        fontSize: 12,
        fontWeight: 500,
        whiteSpace: 'nowrap',
        color: (t) => COLORS[t.palette.mode][tone].fg,
        bgcolor: (t) => COLORS[t.palette.mode][tone].bg,
      }}
    >
      {dot && <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'currentColor' }} />}
      {label}
    </Box>
  );
}