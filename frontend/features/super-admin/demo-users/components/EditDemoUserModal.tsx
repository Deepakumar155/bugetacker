'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { editDemoUserSchema, type EditDemoUserValues } from '../schemas/demo-user.schema';
import { useTenantRolesForDemo, useUpdateDemoUser } from '../hooks/useDemoUsers';
import type { DemoUser } from '../types/demo-users.types';
import { formatExpiryDateTime, previewExpiryFromDuration } from '../utils/format-expiry';

const UNIT_OPTIONS = [
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };

interface EditDemoUserModalProps {
  open: boolean;
  demoUser: DemoUser | null;
  onClose: () => void;
}

export default function EditDemoUserModal({ open, demoUser, onClose }: EditDemoUserModalProps) {
  const toast = useToast();
  const mutation = useUpdateDemoUser();

  const { data: roles = [], isLoading: rolesLoading } = useTenantRolesForDemo(
    demoUser?.tenantId ?? '',
    open && !!demoUser,
  );

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    formState: { errors },
  } = useForm<EditDemoUserValues>({
    resolver: zodResolver(editDemoUserSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      roleId: '',
      isActive: true,
      updateExpiry: false,
      durationValue: '24',
      durationUnit: 'hours',
      notes: '',
    },
  });

  useEffect(() => {
    if (open && demoUser) {
      reset({
        firstName: demoUser.firstName,
        lastName: demoUser.lastName,
        roleId: demoUser.roleId,
        isActive: demoUser.isActive,
        updateExpiry: false,
        durationValue: '24',
        durationUnit: 'hours',
        notes: demoUser.notes ?? '',
      });
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, demoUser, reset]);

  const updateExpiry = watch('updateExpiry');
  const durationValue = watch('durationValue');
  const durationUnit = watch('durationUnit');

  const handleClose = () => {
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: EditDemoUserValues) => {
    if (!demoUser) return;
    mutation.mutate(
      { id: demoUser.id, values },
      {
        onSuccess: () => {
          toast.success(`Demo login "${demoUser.email}" updated`);
          handleClose();
        },
      },
    );
  };

  const roleOptions = roles.map((r) => ({ value: r.id, label: r.roleName }));
  if (demoUser && !roleOptions.some((r) => r.value === demoUser.roleId)) {
    roleOptions.unshift({ value: demoUser.roleId, label: demoUser.roleName });
  }

  const expiryPreview = updateExpiry ? previewExpiryFromDuration(durationValue, durationUnit) : null;

  return (
    <Modal
      open={open && !!demoUser}
      onClose={handleClose}
      title={`Edit Demo Login — ${demoUser?.email ?? ''}`}
      subtitle={demoUser ? `Workspace: ${demoUser.tenantName}` : undefined}
      width={600}
    >
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.25 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Box sx={twoCol}>
          <Input
            dense
            label="First Name *"
            error={!!errors.firstName}
            helperText={errors.firstName?.message}
            {...register('firstName')}
          />
          <Input
            dense
            label="Last Name *"
            error={!!errors.lastName}
            helperText={errors.lastName?.message}
            {...register('lastName')}
          />
        </Box>

        <Controller
          name="roleId"
          control={control}
          render={({ field }) => (
            <Select
              dense
              label="Role *"
              value={field.value}
              onChange={field.onChange}
              options={roleOptions}
              disabled={rolesLoading}
              error={!!errors.roleId}
              helperText={errors.roleId?.message}
            />
          )}
        />

        <Input
          dense
          label="Notes"
          placeholder="Optional note about this demo account"
          error={!!errors.notes}
          helperText={errors.notes?.message}
          {...register('notes')}
        />

        <Controller
          name="isActive"
          control={control}
          render={({ field }) => (
            <CheckboxCard
              checked={field.value}
              onChange={field.onChange}
              title="Account is active"
              description="Uncheck to immediately block login and revoke existing sessions."
            />
          )}
        />

        <Divider />

        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
          Current expiry:{' '}
          <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
            {formatExpiryDateTime(demoUser?.demoExpiresAt)}
          </Box>
        </Typography>

        <Controller
          name="updateExpiry"
          control={control}
          render={({ field }) => (
            <CheckboxCard
              checked={field.value}
              onChange={field.onChange}
              title="Reset expiry duration from now"
              description="Set a new expiry countdown starting immediately when saved."
            />
          )}
        />

        {updateExpiry && (
          <Box sx={twoCol}>
            <Input
              dense
              label="New Duration *"
              type="number"
              slotProps={{ htmlInput: { min: 1 } }}
              error={!!errors.durationValue}
              helperText={errors.durationValue?.message ?? (expiryPreview ? `New expiry: ${expiryPreview}` : undefined)}
              {...register('durationValue')}
            />
            <Controller
              name="durationUnit"
              control={control}
              render={({ field }) => (
                <Select
                  dense
                  label="Unit *"
                  value={field.value}
                  onChange={field.onChange}
                  options={UNIT_OPTIONS}
                />
              )}
            />
          </Box>
        )}

        <ModalActions onCancel={handleClose} submitLabel="Save Changes" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
