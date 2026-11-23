'use client';

import Chip from '@mui/material/Chip';

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  PASSED:      { color: '#22c55e', label: 'Passed' },
  FAILED:      { color: '#ef4444', label: 'Failed' },
  BLOCKED:     { color: '#f97316', label: 'Blocked' },
  SKIPPED:     { color: '#6b7280', label: 'Skipped' },
  IN_PROGRESS: { color: '#3b82f6', label: 'In Progress' },
  NOT_RUN:     { color: '#94a3b8', label: 'Not Run' },
};

export default function ExecutionStatusBadge({ status }: { status?: string }) {
  const key = (status ?? '').toUpperCase();
  const cfg = STATUS_CONFIG[key] ?? { color: '#6b7280', label: status ?? '—' };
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
