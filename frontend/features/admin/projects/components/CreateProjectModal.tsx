'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { createProjectSchema, type CreateProjectValues } from '../schemas/create-project.schema';
import { useCreateProject } from '../hooks/useCreateProject';
import { suggestProjectKey } from '../utils/project-key';
import { PROJECT_STATUS_OPTIONS } from '../types/projects.types';

const DEFAULTS: CreateProjectValues = { name: '', key: '', description: '', status: 'active' };

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreateProjectModal({ open, onClose }: CreateProjectModalProps) {
  const toast = useToast();
  const mutation = useCreateProject();

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    watch,
    formState: { errors, dirtyFields },
  } = useForm<CreateProjectValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: DEFAULTS,
  });

  const name = watch('name');
  useEffect(() => {
    if (!dirtyFields.key) setValue('key', suggestProjectKey(name));
  }, [name, dirtyFields.key, setValue]);

  const handleClose = () => {
    reset(DEFAULTS);
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: CreateProjectValues) =>
    mutation.mutate(values, {
      onSuccess: () => {
        toast.success(`Project "${values.name}" created`);
        handleClose();
      },
    });

  return (
    <Modal open={open} onClose={handleClose} title="Create New Project" width={560}>
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.5 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1.6fr 1fr' } }}>
          <Input
            dense
            label="Project Name *"
            placeholder="e.g. Customer Portal"
            error={!!errors.name}
            helperText={errors.name?.message}
            {...register('name')}
          />
          <Input
            dense
            label="Project Key *"
            placeholder="e.g. CP"
            slotProps={{ htmlInput: { style: { textTransform: 'uppercase' } } }}
            error={!!errors.key}
            helperText={errors.key?.message ?? 'Bug ID prefix, e.g. CP-101'}
            {...register('key')}
          />
        </Box>

        <Input
          dense
          label="Description"
          placeholder="What is this project about?"
          multiline
          minRows={3}
          error={!!errors.description}
          helperText={errors.description?.message}
          {...register('description')}
        />

        <Controller
          name="status"
          control={control}
          render={({ field }) => (
            <Select dense label="Status" value={field.value} onChange={field.onChange} options={PROJECT_STATUS_OPTIONS} />
          )}
        />

        <ModalActions onCancel={handleClose} submitLabel="Create Project" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}