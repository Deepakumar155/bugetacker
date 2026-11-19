import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

interface EmptyStateProps {
  title: string;
  description?: string;
}

export default function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <Box sx={{ py: 8, textAlign: 'center' }}>
      <Typography sx={{ fontSize: 16, fontWeight: 600 }}>{title}</Typography>
      {description && <Typography sx={{ mt: 0.5, fontSize: 14, color: 'text.secondary' }}>{description}</Typography>}
    </Box>
  );
}