'use client';

import Modal from '@/components/ui/Modal/Modal';
import NewProjectForm from './NewProjectForm';
import type { Project } from '../types/projects.types';

interface EditProjectModalProps {
  open: boolean;
  project: Project | null;
  onClose: () => void;
  onUpdated?: (updatedProject?: Project) => void;
}

export default function EditProjectModal({
  open,
  project,
  onClose,
  onUpdated,
}: EditProjectModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Edit Project" width={820}>
      <NewProjectForm
        isModal
        project={project}
        onCancel={onClose}
        onSuccess={(updated) => {
          onUpdated?.(updated);
          onClose();
        }}
      />
    </Modal>
  );
}
