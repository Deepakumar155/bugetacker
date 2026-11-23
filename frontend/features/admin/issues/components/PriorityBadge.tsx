'use client';

import Chip from '@mui/material/Chip';

const PRIORITY_CONFIG: Record<string, { label: string; color: string }> = {
  critical: { label: 'Critical', color: '#ef4444' },
  high:     { label: 'High',     color: '#f97316' },
  medium:   { label: 'Medium',   color: '#eab308' },
  low:      { label: 'Low',      color: '#22c55e' },
};

export default function PriorityBadge({ priority }: { priority?: string }) {
  const key = (priority ?? '').toLowerCase();
  const cfg = PRIORITY_CONFIG[key] ?? { label: priority ?? '—', color: '#6b7280' };
  return (
    <Chip
      label={cfg.label}
      size="small"
      sx={{
        bgcolor: cfg.color + '22',
        color: cfg.color,
        border: `1px solid ${cfg.color}55`,
        fontWeight: 600,
        fontSize: 11,
        height: 22,
      }}
    />
  );
}
