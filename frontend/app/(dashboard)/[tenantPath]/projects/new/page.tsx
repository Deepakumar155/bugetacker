import type { Metadata } from 'next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import NewProjectForm from '@/features/admin/projects/components/NewProjectForm';

export const metadata: Metadata = {
  title: 'Create Project | INAI Bug Tracker',
};

export default function NewProjectPage() {
  return (
    <PageContainer>
      <Box sx={{ mb: 2 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary', fontWeight: 500 }}>
          Projects &rsaquo; Project Management &rsaquo;{' '}
          <Box component="span" sx={{ color: 'primary.main', fontWeight: 600 }}>
            Create Project
          </Box>
        </Typography>
      </Box>
      <NewProjectForm />
    </PageContainer>
  );
}
