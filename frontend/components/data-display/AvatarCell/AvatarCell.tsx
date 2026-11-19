'use client';

import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { getInitials } from '@/lib/utils';

const COLORS = ['#6366F1', '#14B8A6', '#F59E0B', '#EC4899', '#0EA5E9', '#8B5CF6'];

const colorFor = (name: string) => COLORS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % COLORS.length];

interface AvatarCellProps {
  name: string;
  subtitle?: string;
}

export default function AvatarCell({ name, subtitle }: AvatarCellProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
      <Avatar sx={{ width: 36, height: 36, fontSize: 13, fontWeight: 600, color: '#fff', bgcolor: colorFor(name) }}>
        {getInitials(name)}
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap sx={{ maxWidth: 240, fontSize: 14, fontWeight: 600 }}>
          {name}
        </Typography>
        {subtitle && (
          <Typography noWrap sx={{ maxWidth: 240, fontSize: 12, color: 'text.secondary' }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    </Box>
  );
}