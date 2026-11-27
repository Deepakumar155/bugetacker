import type { Metadata } from 'next';
import ProjectDetailView from '@/features/admin/projects/components/ProjectDetailView';

export const metadata: Metadata = {
  title: 'Project Details | INAI Bug Tracker',
};

export default function ProjectDetailPage() {
  return <ProjectDetailView />;
}
