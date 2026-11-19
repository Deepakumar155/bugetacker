'use client';

import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';

interface CheckboxCardProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description?: string;
}

export default function CheckboxCard({ checked, onChange, title, description }: CheckboxCardProps) {
  return (
    <Box
      component="label"
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1.25,
        p: 1.5,
        cursor: 'pointer',
        borderRadius: '10px',
        border: '1px solid',
        borderColor: checked ? 'primary.main' : 'divider',
        bgcolor: (t) => (checked ? alpha(t.palette.primary.main, 0.08) : 'transparent'),
        '&:hover': { borderColor: checked ? 'primary.main' : 'text.secondary' },
      }}
    >
      <Checkbox size="small" checked={checked} onChange={(e) => onChange(e.target.checked)} sx={{ p: 0, mt: 0.25 }} />
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{title}</Typography>
        {description && <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{description}</Typography>}
      </Box>
    </Box>
  );
}