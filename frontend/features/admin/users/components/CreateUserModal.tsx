'use client';

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import GeneratedPasswordField from '@/components/ui/GeneratedPasswordField/GeneratedPasswordField';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { createUserSchema, type CreateUserValues } from '../schemas/create-user.schema';
import { useCreateUser } from '../hooks/useCreateUser';
import { useTenantUsage } from '../hooks/useTenantUsage';
import { CREATABLE_ROLE_OPTIONS } from '../types/users.types';

const DEFAULTS: CreateUserValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  role: 'developer',
  temporaryPassword: '',
  requirePasswordReset: true,
};

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };

interface CreateUserModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreateUserModal({ open, onClose }: CreateUserModalProps) {
  const toast = useToast();
  const mutation = useCreateUser();
  const { data: usage } = useTenantUsage();

  const limitReached = !!usage && usage.usersUsed >= usage.usersLimit;

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: DEFAULTS,
  });

  const handleClose = () => {
    reset(DEFAULTS);
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: CreateUserValues) =>
    mutation.mutate(values, {
      onSuccess: () => {
        toast.success(`${values.firstName} ${values.lastName} added as ${values.role}`);
        handleClose();
      },
    });

  return (
    <Modal open={open} onClose={handleClose} title="Add New User" width={600}>
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.5 }}>
        {limitReached && usage && (
          <Alert severity="warning">
            User limit reached ({usage.usersUsed}/{usage.usersLimit}). Contact your platform administrator to increase it.
          </Alert>
        )}
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Box sx={twoCol}>
          <Input
            dense
            label="First Name *"
            placeholder="First name"
            error={!!errors.firstName}
            helperText={errors.firstName?.message}
            {...register('firstName')}
          />
          <Input
            dense
            label="Last Name *"
            placeholder="Last name"
            error={!!errors.lastName}
            helperText={errors.lastName?.message}
            {...register('lastName')}
          />
        </Box>

        <Box sx={twoCol}>
          <Input
            dense
            label="Email *"
            type="email"
            placeholder="name@company.com"
            error={!!errors.email}
            helperText={errors.email?.message ?? 'Login email for this user'}
            {...register('email')}
          />
          <Input
            dense
            label="Phone"
            placeholder="+91 9876543210"
            error={!!errors.phone}
            helperText={errors.phone?.message}
            {...register('phone')}
          />
        </Box>

        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <Select dense label="Role *" value={field.value} onChange={field.onChange} options={CREATABLE_ROLE_OPTIONS} />
          )}
        />

        <GeneratedPasswordField
          label="Temporary Password *"
          placeholder="Enter or generate temporary password"
          onGenerate={(pwd) => setValue('temporaryPassword', pwd, { shouldValidate: true })}
          error={!!errors.temporaryPassword}
          helperText={
            errors.temporaryPassword?.message ??
            'Min 8 chars with uppercase, lowercase, number and special character.'
          }
          {...register('temporaryPassword')}
        />

        <Controller
          name="requirePasswordReset"
          control={control}
          render={({ field }) => (
            <CheckboxCard
              checked={field.value}
              onChange={field.onChange}
              title="Require password reset on first login"
              description="The user must choose a permanent password after signing in with the temporary one."
            />
          )}
        />

        <ModalActions
          onCancel={handleClose}
          submitLabel="Add User"
          loading={mutation.isPending}
          disabled={limitReached}
        />
      </Box>
    </Modal>
  );
}