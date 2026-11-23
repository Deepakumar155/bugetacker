'use client';

import Modal from '@/components/ui/Modal/Modal';
import NewProjectForm from './NewProjectForm';

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreateProjectModal({ open, onClose }: CreateProjectModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Create New Project" width={820}>
      <NewProjectForm isModal onCancel={onClose} onSuccess={onClose} />
    </Modal>
  );
}
