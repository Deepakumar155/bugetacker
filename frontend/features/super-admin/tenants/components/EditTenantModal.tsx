'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { editTenantSchema, type EditTenantValues } from '../schemas/edit-tenant.schema';
import { useUpdateTenant } from '../hooks/useUpdateTenant';
import { usePlans } from '../hooks/usePlans';
import type { Tenant } from '../types/tenants.types';

const EMPTY: EditTenantValues = {
  name: '',
  adminEmail: '',
  adminPhone: '',
  industry: '',
  domain: '',
  planId: '',
  maxEmployees: '1',
  maxAdmins: '1',
  status: 'active',
};

const toDefaults = (t: Tenant): EditTenantValues => ({
  name: t.name,
  adminEmail: t.adminEmail,
  adminPhone: t.adminPhone ?? '',
  industry: t.industry ?? '',
  domain: t.domain ?? '',
  planId: t.planId,
  maxEmployees: String(t.maxUsers),
  maxAdmins: String(t.maxAdmins ?? 1),
  status: t.isActive ? 'active' : 'inactive',
});

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

interface EditTenantModalProps {
  open: boolean;
  tenant: Tenant | null;
  onClose: () => void;
}

export default function EditTenantModal({ open, tenant, onClose }: EditTenantModalProps) {
  const toast = useToast();
  const { data: plans = [], isLoading: plansLoading } = usePlans();
  const mutation = useUpdateTenant();

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors },
  } = useForm<EditTenantValues>({
    resolver: zodResolver(editTenantSchema),
    defaultValues: tenant ? toDefaults(tenant) : EMPTY,
  });

  // Modal thirakkum podhu andha tenant-oda data-va form-la load pannum
  useEffect(() => {
    if (open && tenant) {
      reset(toDefaults(tenant));
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tenant, reset]);

  const handleClose = () => {
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: EditTenantValues) => {
    if (!tenant) return;

    // Ippo irukkura users-ku keezha limit kuraikka koodadhu
    if (Number(values.maxEmployees) < tenant.usersCount) {
      setError('maxEmployees', { message: `Already ${tenant.usersCount} users in this tenant` });
      return;
    }

    mutation.mutate(
      { id: tenant.id, values },
      {
        onSuccess: () => {
          toast.success(`Tenant "${values.name}" updated`);
          handleClose();
        },
      },
    );
  };

  // Tenant-oda current plan inactive-a irundhaalum dropdown-la kaattum
  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }));
  if (tenant && !planOptions.some((o) => o.value === tenant.planId)) {
    planOptions.unshift({ value: tenant.planId, label: tenant.planName });
  }

  return (
    <Modal open={open && !!tenant} onClose={handleClose} title={`Edit Tenant — ${tenant?.name ?? ''}`}>
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.5 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Box sx={twoCol}>
          <Input
            dense
            label="Tenant Name *"
            error={!!errors.name}
            helperText={errors.name?.message ?? "Letters, numbers, spaces, and company symbols (&, ., ,, -, ', ()) only"}
            {...register('name')}
          />
          <Input
            dense
            label="Slug"
            value={tenant?.slug ?? ''}
            disabled
            helperText="Cannot be changed"
          />
        </Box>

        <Box sx={twoCol}>
          <Input
            dense
            label="Admin Email"
            type="email"
            error={!!errors.adminEmail}
            helperText={errors.adminEmail?.message}
            {...register('adminEmail')}
          />
          <Input
            dense
            label="Admin Phone"
            placeholder="+91 9876543210"
            error={!!errors.adminPhone}
            helperText={errors.adminPhone?.message ?? '10-digit mobile number'}
            {...register('adminPhone')}
          />
        </Box>

        <Box sx={twoCol}>
          <Input
            dense
            label="Industry"
            placeholder="e.g. Information Technology"
            error={!!errors.industry}
            helperText={errors.industry?.message ?? 'Letters and words only'}
            {...register('industry')}
          />
          <Input
            dense
            label="Domain"
            placeholder="e.g. company.com"
            error={!!errors.domain}
            helperText={errors.domain?.message ?? 'e.g. company.com (must include valid domain extension)'}
            {...register('domain')}
          />
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: '1.2fr 1fr 1fr 1fr' } }}>
          <Controller
            name="planId"
            control={control}
            render={({ field }) => (
              <Select
                dense
                label="Plan"
                value={field.value}
                onChange={field.onChange}
                options={planOptions}
                placeholder={plansLoading ? 'Loading plans...' : 'Select plan'}
                error={!!errors.planId}
                helperText={errors.planId?.message}
              />
            )}
          />
          <Input
            dense
            label="Max Employees"
            type="number"
            error={!!errors.maxEmployees}
            helperText={errors.maxEmployees?.message}
            {...register('maxEmployees')}
          />
          <Input
            dense
            label="Max Admins"
            type="number"
            error={!!errors.maxAdmins}
            helperText={errors.maxAdmins?.message}
            {...register('maxAdmins')}
          />
          <Controller
            name="status"
            control={control}
            render={({ field }) => (
              <Select
                dense
                label="Status"
                value={field.value}
                onChange={(v) => field.onChange(v)}
                options={STATUS_OPTIONS}
              />
            )}
          />
        </Box>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
          <Button variant="outlined" color="inherit" onClick={handleClose} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Save Details
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}