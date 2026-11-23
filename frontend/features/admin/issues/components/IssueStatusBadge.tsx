'use client';

import Chip from '@mui/material/Chip';

export default function IssueStatusBadge({
  statusName,
  statusColor,
}: {
  statusName?: string;
  statusColor?: string;
}) {
  const color = statusColor ?? '#6b7280';
  const label = statusName ?? 'Open';
  return (
    <Chip
      label={label}
      size="small"
      sx={{
        bgcolor: color + '22',
        color: color,
        border: `1px solid ${color}55`,
        fontWeight: 600,
        fontSize: 11,
        height: 22,
      }}
    />
  );
}
