
import type { Metadata } from 'next';
import ProjectsView from '@/features/admin/projects/components/ProjectsView';

export const metadata: Metadata = {
  title: 'Projects | INAI Bug Tracer',
};

export default function ProjectsPage() {
  return <ProjectsView />;
}
