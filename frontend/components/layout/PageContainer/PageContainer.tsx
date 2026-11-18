import { ReactNode } from 'react';
import Box from '@mui/material/Box';

export default function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ width: '100%', maxWidth: 1368, mx: 'auto', px: { xs: 2, sm: 3, md: 4 }, py: 4 }}>
      {children}
    </Box>
  );
}