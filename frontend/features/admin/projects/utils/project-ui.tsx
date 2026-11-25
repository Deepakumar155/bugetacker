'use client';

import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import Card from '@/components/ui/Card/Card';

export function isWaterfallMethodology(name?: string | null): boolean {
  const lower = (name ?? '').toLowerCase();
  return lower.includes('waterfall') || lower.includes('milestone') || lower.includes('phase');
}

export function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function calcDurationDays(start?: string | null, end?: string | null): string {
  if (!start || !end) return '—';
  const s = new Date(start.length === 10 ? `${start}T00:00:00` : start);
  const e = new Date(end.length === 10 ? `${end}T00:00:00` : end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '—';
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff >= 0 ? `${diff} Day${diff === 1 ? '' : 's'}` : '—';
}

const MONOGRAM_COLORS = ['#E11D48', '#5B45F5', '#0284C7', '#059669', '#D97706', '#7C3AED'];

export function ProjectMonogram({
  name,
  size = 44,
}: {
  name?: string | null;
  size?: number;
}) {
  const letter = (name?.trim().charAt(0) || 'P').toUpperCase();
  let hash = 0;
  for (const ch of name ?? 'P') hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  const bg = MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length];

  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: '10px',
        bgcolor: bg,
        color: '#FFFFFF',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: Math.round(size * 0.44),
        flexShrink: 0,
      }}
    >
      {letter}
    </Box>
  );
}

export function MethodologyPill({ name }: { name?: string | null }) {
  const label = name || 'Agile';
  const waterfall = isWaterfallMethodology(label);
  const color = waterfall ? '#0EA5E9' : '#635BFF';
  return (
    <Chip
      size="small"
      icon={
        waterfall ? (
          <LayersOutlinedIcon sx={{ fontSize: '14px !important', color: `${color} !important` }} />
        ) : (
          <BoltOutlinedIcon sx={{ fontSize: '14px !important', color: `${color} !important` }} />
        )
      }
      label={label}
      sx={{
        height: 24,
        fontSize: 11.5,
        fontWeight: 600,
        color,
        bgcolor: waterfall ? 'rgba(14, 165, 233, 0.12)' : 'rgba(99, 91, 255, 0.12)',
        border: `1px solid ${waterfall ? 'rgba(14, 165, 233, 0.28)' : 'rgba(99, 91, 255, 0.28)'}`,
        '& .MuiChip-label': { px: 1 },
      }}
    />
  );
}

function getToneForStatus(label: string) {
  const l = label.toLowerCase();
  if (l.includes('complete') || l.includes('done') || l.includes('active') || l.includes('green') || l.includes('track')) {
    return { color: '#10B981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.28)' };
  }
  if (l.includes('progress') || l.includes('running') || l.includes('open')) {
    return { color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.28)' };
  }
  if (l.includes('hold') || l.includes('attention') || l.includes('medium')) {
    return { color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.28)' };
  }
  if (l.includes('risk') || l.includes('delay') || l.includes('high') || l.includes('critical') || l.includes('cancel')) {
    return { color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.28)' };
  }
  return { color: '#64748B', bg: 'rgba(100, 116, 139, 0.12)', border: 'rgba(100, 116, 139, 0.25)' };
}

export function StatusPill({
  name,
  fallback = 'Active',
}: {
  name?: string | null;
  fallback?: string;
}) {
  const label = name || fallback;
  const tone = getToneForStatus(label);
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.35,
        borderRadius: '999px',
        fontSize: 11.5,
        fontWeight: 600,
        color: tone.color,
        bgcolor: tone.bg,
        border: `1px solid ${tone.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: tone.color }} />
      {label}
    </Box>
  );
}

export function PriorityPill({ name }: { name?: string | null }) {
  const label = name || 'Medium';
  const l = label.toLowerCase();
  let tone = { color: '#10B981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.25)' };
  if (l.includes('critical') || l.includes('urgent') || l.includes('high')) {
    tone = { color: '#EF4444', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.25)' };
  } else if (l.includes('medium') || l.includes('normal')) {
    tone = { color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.25)' };
  }
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.65,
        px: 1.1,
        py: 0.3,
        borderRadius: '999px',
        fontSize: 11.5,
        fontWeight: 600,
        color: tone.color,
        bgcolor: tone.bg,
        border: `1px solid ${tone.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: tone.color }} />
      {label}
    </Box>
  );
}

export function HealthPill({ name }: { name?: string | null }) {
  if (!name) return null;
  const tone = getToneForStatus(name);
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.65,
        px: 1.15,
        py: 0.3,
        borderRadius: '999px',
        fontSize: 11.5,
        fontWeight: 600,
        color: tone.color,
        bgcolor: tone.bg,
        border: `1px solid ${tone.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: tone.color }} />
      Health: {name}
    </Box>
  );
}

export function KpiStatCard({
  icon,
  iconBg,
  iconColor,
  value,
  label,
}: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  value: number | string;
  label: string;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: '12px',
        display: 'flex',
        alignItems: 'center',
        gap: 1.75,
        bgcolor: 'background.paper',
        borderColor: 'divider',
      }}
    >
      <Box
        sx={{
          width: 44,
          height: 44,
          borderRadius: '10px',
          bgcolor: iconBg,
          color: iconColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>{value}</Typography>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.25 }} noWrap>
          {label}
        </Typography>
      </Box>
    </Paper>
  );
}

export function ProgressDonut({
  percent,
  label = 'Overall Progress',
  size = 132,
}: {
  percent: number;
  label?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#10B981"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          px: 1,
        }}
      >
        <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.1 }}>{clamped}%</Typography>
        <Typography sx={{ fontSize: 10.5, color: 'text.secondary', mt: 0.25 }}>{label}</Typography>
      </Box>
    </Box>
  );
}

export function SectionCard({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card sx={{ p: 2.5, borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}>
      {(title || action) && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, gap: 1 }}>
          {title && <Typography sx={{ fontSize: 15.5, fontWeight: 700 }}>{title}</Typography>}
          {action}
        </Box>
      )}
      {children}
    </Card>
  );
}
