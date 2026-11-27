
import type { Metadata } from 'next';
import ProjectsView from '@/features/admin/projects/components/ProjectsView';

export const metadata: Metadata = {
  title: 'Projects | INAI Bug Tracker',
};

export default function ProjectsPage() {
  return <ProjectsView />;
}
