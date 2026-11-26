'use client';

import { useEffect, useMemo } from 'react';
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
import { useRoles } from '@/features/admin/roles/hooks/useRoles';

const DEFAULTS: CreateUserValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  role: '',
  temporaryPassword: '',
  requirePasswordReset: true,
};

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };

import { ADMIN_ROLE_NAMES } from '@/lib/permissions';

function isAdminRoleItem(role?: { role_name: string; permissions?: Record<string, boolean> }): boolean {
  if (!role) return false;
  const name = role.role_name.trim().toLowerCase();
  return ADMIN_ROLE_NAMES.has(name) || Boolean(role.permissions?.admin) || Boolean(role.permissions?.['*']);
}

interface CreateUserModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreateUserModal({ open, onClose }: CreateUserModalProps) {
  const toast = useToast();
  const mutation = useCreateUser();
  const { data: usage } = useTenantUsage();
  const { data: roles = [] } = useRoles({ enabled: open });
  const roleOptions = useMemo(
    () => roles.map((r) => ({ value: r.role_name, label: r.role_name })),
    [roles],
  );

  const userLimitReached = !!usage && usage.usersLimit > 0 && usage.usersUsed >= usage.usersLimit;
  const adminLimitReached = !!usage && usage.adminsLimit > 0 && usage.adminsUsed >= usage.adminsLimit;

  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: DEFAULTS,
  });

  const selectedRole = watch('role');
  const selectedRoleObj = useMemo(
    () => roles.find((r) => r.role_name === selectedRole),
    [roles, selectedRole],
  );
  const selectedRoleIsAdmin = isAdminRoleItem(selectedRoleObj);
  const blockedByAdminLimit = adminLimitReached && selectedRoleIsAdmin;

  useEffect(() => {
    if (!open || roles.length === 0 || selectedRole) return;
    const preferredRole = adminLimitReached
      ? (roles.find((r) => !isAdminRoleItem(r)) ?? roles[0])
      : roles[0];
    setValue('role', preferredRole.role_name, { shouldValidate: false });
  }, [open, roles, selectedRole, adminLimitReached, setValue]);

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
        {userLimitReached && usage && (
          <Alert severity="warning">
            User limit reached ({usage.usersUsed}/{usage.usersLimit}). Contact your platform administrator to increase it.
          </Alert>
        )}
        {!userLimitReached && blockedByAdminLimit && usage && (
          <Alert severity="warning">
            Admin limit reached ({usage.adminsUsed}/{usage.adminsLimit}). Choose a non-admin role, or ask your platform administrator to increase max admins.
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
            <Select
              dense
              label="Role *"
              value={field.value}
              onChange={field.onChange}
              options={roleOptions}
              error={!!errors.role}
              helperText={errors.role?.message}
            />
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
          disabled={userLimitReached || blockedByAdminLimit}
        />
      </Box>
    </Modal>
  );
}