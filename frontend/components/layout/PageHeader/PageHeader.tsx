import { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode; // right side button (example: "Add tenant")
}

export default function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <Box sx={{ mb: 4, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
      <Box>
        <Typography component="h1" sx={{ fontSize: 28, fontWeight: 600, lineHeight: 1.2 }}>
          {title}
        </Typography>
        {subtitle && <Typography sx={{ mt: 0.75, fontSize: 15, color: 'text.secondary' }}>{subtitle}</Typography>}
      </Box>
      {action}
    </Box>
  );
}