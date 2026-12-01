'use client';

import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import Button from '@/components/ui/Button/Button';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import GeneratedPasswordField from '@/components/ui/GeneratedPasswordField/GeneratedPasswordField';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { overlay } from '@/lib/ui-colors';
import type { Tenant } from '@/features/super-admin/tenants/types/tenants.types';
import { createDemoUserSchema, type CreateDemoUserValues } from '../schemas/demo-user.schema';
import { useCreateDemoUser, useTenantRolesForDemo } from '../hooks/useDemoUsers';
import type { DemoUser, DurationUnit } from '../types/demo-users.types';
import { formatExpiryDateTime, previewExpiryFromDuration } from '../utils/format-expiry';

const DEFAULTS: CreateDemoUserValues = {
  tenantId: '',
  roleId: '',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  durationValue: '24',
  durationUnit: 'hours',
  notes: '',
  mustChangePassword: false,
};

const DURATION_PRESETS: { label: string; value: string; unit: DurationUnit }[] = [
  { label: '1 Hour', value: '1', unit: 'hours' },
  { label: '24 Hours', value: '24', unit: 'hours' },
  { label: '3 Days', value: '3', unit: 'days' },
  { label: '7 Days', value: '7', unit: 'days' },
  { label: '14 Days', value: '14', unit: 'days' },
  { label: '30 Days', value: '30', unit: 'days' },
];

const UNIT_OPTIONS = [
  { value: 'minutes', label: 'Minutes' },
  { value: 'hours', label: 'Hours' },
  { value: 'days', label: 'Days' },
];

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };
const sectionTitle = { fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' } as const;

interface CreatedCredentials {
  demoUser: DemoUser;
  plainPassword: string;
}

interface CreateDemoUserModalProps {
  open: boolean;
  tenants: Tenant[];
  onClose: () => void;
}

export default function CreateDemoUserModal({ open, tenants, onClose }: CreateDemoUserModalProps) {
  const toast = useToast();
  const mutation = useCreateDemoUser();
  const [created, setCreated] = useState<CreatedCredentials | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateDemoUserValues>({
    resolver: zodResolver(createDemoUserSchema),
    defaultValues: DEFAULTS,
  });

  const selectedTenantId = watch('tenantId');
  const selectedRoleId = watch('roleId');
  const durationValue = watch('durationValue');
  const durationUnit = watch('durationUnit');

  const activeTenants = tenants.filter((t) => t.isActive);
  const { data: roles = [], isLoading: rolesLoading } = useTenantRolesForDemo(selectedTenantId, open && !created);

  useEffect(() => {
    if (!open || created) return;
    if (roles.length === 0) {
      if (selectedRoleId) setValue('roleId', '', { shouldValidate: false });
      return;
    }
    const stillValid = roles.some((r) => r.id === selectedRoleId);
    if (!stillValid) {
      setValue('roleId', roles[0].id, { shouldValidate: false });
    }
  }, [open, created, roles, selectedRoleId, setValue]);

  const handleClose = () => {
    reset(DEFAULTS);
    setCreated(null);
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: CreateDemoUserValues) => {
    mutation.mutate(values, {
      onSuccess: (demoUser) => {
        toast.success(`Demo login created for ${demoUser.email}`);
        setCreated({ demoUser, plainPassword: values.password });
      },
    });
  };

  const handleCopyCredentials = async () => {
    if (!created) return;
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
    const text = [
      `Login URL: ${loginUrl}`,
      `Email: ${created.demoUser.email}`,
      `Password: ${created.plainPassword}`,
      `Workspace: ${created.demoUser.tenantName} (${created.demoUser.roleName})`,
      `Expires At: ${formatExpiryDateTime(created.demoUser.demoExpiresAt)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      toast.success('Demo login credentials copied to clipboard');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const tenantOptions = activeTenants.map((t) => ({ value: t.id, label: `${t.name} (${t.slug})` }));
  const roleOptions = roles.map((r) => ({ value: r.id, label: r.roleName }));
  const expiryPreview = previewExpiryFromDuration(durationValue, durationUnit);

  return (
    <Modal open={open} onClose={handleClose} title={created ? 'Demo Login Ready' : 'Create Demo Login'} width={640}>
      {created ? (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Alert icon={<CheckCircleOutlinedIcon />} severity="success">
            Demo account created. Share these credentials — the password will not be displayed again.
          </Alert>

          <Box
            sx={{
              p: 2,
              borderRadius: '12px',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: (t) => overlay(t, 0.03),
              display: 'grid',
              gap: 1.25,
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Workspace</Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                {created.demoUser.tenantName} ({created.demoUser.roleName})
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Login Email</Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600, fontFamily: 'monospace' }}>
                {created.demoUser.email}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Password</Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600, fontFamily: 'monospace' }}>
                {created.plainPassword}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Expires At</Typography>
              <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                {formatExpiryDateTime(created.demoUser.demoExpiresAt)}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
            <Button variant="outlined" startIcon={<ContentCopyOutlinedIcon />} onClick={handleCopyCredentials}>
              Copy Credentials
            </Button>
            <Button onClick={handleClose}>Done</Button>
          </Box>
        </Box>
      ) : (
        <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.25 }}>
          {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

          <Typography sx={sectionTitle}>Workspace & Role</Typography>

          <Box sx={twoCol}>
            <Controller
              name="tenantId"
              control={control}
              render={({ field }) => (
                <Select
                  dense
                  label="Tenant Workspace *"
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    setValue('roleId', '', { shouldValidate: false });
                  }}
                  options={tenantOptions}
                  placeholder={activeTenants.length === 0 ? 'No active tenants available' : 'Select tenant'}
                  error={!!errors.tenantId}
                  helperText={errors.tenantId?.message}
                />
              )}
            />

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
                  disabled={!selectedTenantId || rolesLoading}
                  placeholder={
                    !selectedTenantId
                      ? 'Select tenant first'
                      : rolesLoading
                        ? 'Loading roles...'
                        : 'Select role'
                  }
                  error={!!errors.roleId}
                  helperText={errors.roleId?.message}
                />
              )}
            />
          </Box>

          <Divider />
          <Typography sx={sectionTitle}>Demo User Credentials</Typography>

          <Box sx={twoCol}>
            <Input
              dense
              label="First Name *"
              placeholder="e.g. Demo"
              error={!!errors.firstName}
              helperText={errors.firstName?.message}
              {...register('firstName')}
            />
            <Input
              dense
              label="Last Name *"
              placeholder="e.g. Prospect"
              error={!!errors.lastName}
              helperText={errors.lastName?.message}
              {...register('lastName')}
            />
          </Box>

          <Input
            dense
            label="Login Email *"
            type="email"
            placeholder="demo.user@company.com"
            error={!!errors.email}
            helperText={errors.email?.message ?? 'User signs in at /login with this email and password'}
            {...register('email')}
          />

          <GeneratedPasswordField
            label="Demo Password *"
            placeholder="Enter or generate demo password"
            onGenerate={(pwd) => setValue('password', pwd, { shouldValidate: true })}
            error={!!errors.password}
            helperText={
              errors.password?.message ??
              'Min 8 chars with uppercase, lowercase, number, and special character.'
            }
            {...register('password')}
          />

          <Divider />
          <Typography sx={sectionTitle}>Expiry Duration</Typography>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {DURATION_PRESETS.map((preset) => {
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

          <Box sx={twoCol}>
            <Input
              dense
              label="Duration *"
              type="number"
              slotProps={{ htmlInput: { min: 1 } }}
              error={!!errors.durationValue}
              helperText={errors.durationValue?.message ?? (expiryPreview ? `Expires on ${expiryPreview}` : undefined)}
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

          <Input
            dense
            label="Notes (Optional)"
            placeholder="e.g. Sales demo for Acme team"
            error={!!errors.notes}
            helperText={errors.notes?.message}
            {...register('notes')}
          />

          <Controller
            name="mustChangePassword"
            control={control}
            render={({ field }) => (
              <CheckboxCard
                checked={field.value}
                onChange={field.onChange}
                title="Require password change on first login"
                description="Leave unchecked for instant demo access without prompting for a new password."
              />
            )}
          />

          <ModalActions onCancel={handleClose} submitLabel="Create Demo Login" loading={mutation.isPending} />
        </Box>
      )}
    </Modal>
  );
}
