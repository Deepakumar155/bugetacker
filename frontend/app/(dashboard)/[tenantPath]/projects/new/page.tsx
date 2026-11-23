import type { Metadata } from 'next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import NewProjectForm from '@/features/admin/projects/components/NewProjectForm';

export const metadata: Metadata = {
  title: 'New Project | INAI Bug Tracer',
};

export default function NewProjectPage() {
  return (
    <PageContainer>
      <Box sx={{ mb: 2 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 500 }}>
          Home &rsaquo; Projects &rsaquo; <span style={{ color: '#6366F1' }}>New</span>
        </Typography>
      </Box>
      <NewProjectForm />
    </PageContainer>
  );
}
