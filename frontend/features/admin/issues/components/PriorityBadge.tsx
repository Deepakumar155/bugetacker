'use client';

import Chip from '@mui/material/Chip';

const PRIORITY_CONFIG: Record<string, { label: string; color: string }> = {
  critical: { label: 'Critical', color: '#ef4444' },
  high:     { label: 'High',     color: '#f97316' },
  medium:   { label: 'Medium',   color: '#eab308' },
  low:      { label: 'Low',      color: '#22c55e' },
};

export default function PriorityBadge({ priority, colorHex }: { priority?: string; colorHex?: string }) {
  const key = (priority ?? '').trim().toLowerCase();
  const cfg = PRIORITY_CONFIG[key];
  const color = colorHex || cfg?.color || '#6b7280';
  const label = priority?.trim() || cfg?.label || '—';

  return (
    <Chip
      label={label}
      size="small"
      sx={{
        bgcolor: color + '22',
        color,
        border: `1px solid ${color}55`,
        fontWeight: 600,
        fontSize: 11,
        height: 22,
      }}
    />
  );
}
