'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { extendDemoUserSchema, type ExtendDemoUserValues } from '../schemas/demo-user.schema';
import { useExtendDemoUser } from '../hooks/useDemoUsers';
import type { DemoUser, DurationUnit } from '../types/demo-users.types';
import { formatExpiryDateTime, previewExpiryFromDuration } from '../utils/format-expiry';

const PRESETS: { label: string; value: string; unit: DurationUnit }[] = [
  { label: '+1 Hour', value: '1', unit: 'hours' },
  { label: '+24 Hours', value: '24', unit: 'hours' },
  { label: '+3 Days', value: '3', unit: 'days' },
  { label: '+7 Days', value: '7', unit: 'days' },
  { label: '+30 Days', value: '30', unit: 'days' },
];

const UNIT_OPTIONS = [
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

interface ExtendDemoUserModalProps {
  open: boolean;
  demoUser: DemoUser | null;
  onClose: () => void;
}

export default function ExtendDemoUserModal({ open, demoUser, onClose }: ExtendDemoUserModalProps) {
  const toast = useToast();
  const mutation = useExtendDemoUser();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<ExtendDemoUserValues>({
    resolver: zodResolver(extendDemoUserSchema),
    defaultValues: {
      durationValue: '24',
      durationUnit: 'hours',
      fromNow: true,
      reactivate: true,
    },
  });

  useEffect(() => {
    if (open && demoUser) {
      reset({
        durationValue: '24',
        durationUnit: 'hours',
        fromNow: demoUser.status !== 'active',
        reactivate: true,
      });
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, demoUser, reset]);

  const durationValue = watch('durationValue');
  const durationUnit = watch('durationUnit');
  const fromNow = watch('fromNow');

  const handleClose = () => {
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: ExtendDemoUserValues) => {
    if (!demoUser) return;
    mutation.mutate(
      { id: demoUser.id, values },
      {
        onSuccess: (updated) => {
          toast.success(`Extended expiry for ${updated.email} to ${formatExpiryDateTime(updated.demoExpiresAt)}`);
          handleClose();
        },
      },
    );
  };

  const preview = previewExpiryFromDuration(
    durationValue,
    durationUnit,
    fromNow ? null : demoUser?.demoExpiresAt,
  );

  return (
    <Modal
      open={open && !!demoUser}
      onClose={handleClose}
      title="Extend Demo Expiry"
      subtitle={demoUser ? `${demoUser.email} · ${demoUser.tenantName}` : undefined}
      width={540}
    >
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.25 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
          Current expiry:{' '}
          <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
            {formatExpiryDateTime(demoUser?.demoExpiresAt)}
          </Box>
        </Typography>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {PRESETS.map((preset) => {
            const selected = durationValue === preset.value && durationUnit === preset.unit;
            return (
              <Chip
                key={preset.label}
                label={preset.label}
                size="small"
                clickable
                color={selected ? 'primary' : 'default'}
                variant={selected ? 'filled' : 'outlined'}
                onClick={() => {
                  setValue('durationValue', preset.value, { shouldValidate: true });
                  setValue('durationUnit', preset.unit, { shouldValidate: true });
                }}
              />
            );
          })}
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <Input
            dense
            label="Duration *"
            type="number"
            slotProps={{ htmlInput: { min: 1 } }}
            error={!!errors.durationValue}
            helperText={errors.durationValue?.message ?? (preview ? `New expiry: ${preview}` : undefined)}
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

        <Controller
          name="fromNow"
          control={control}
          render={({ field }) => (
            <CheckboxCard
              checked={field.value}
              onChange={field.onChange}
              title="Calculate from current time"
              description="When unchecked, the duration is added onto the current expiry timestamp (if still active)."
            />
          )}
        />

        <Controller
          name="reactivate"
          control={control}
          render={({ field }) => (
            <CheckboxCard
              checked={field.value}
              onChange={field.onChange}
              title="Ensure account is active"
              description="Automatically re-enable this demo account if it was previously deactivated or expired."
            />
          )}
        />

        <ModalActions onCancel={handleClose} submitLabel="Update Expiry" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
