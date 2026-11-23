'use client';

import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MuiButton from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import Select from '@/components/ui/Select/Select';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { generatePassword, slugify } from '@/lib/utils';
import { createTenantSchema, type CreateTenantValues } from '../schemas/tenant.schema';
import { useCreateTenant } from '../hooks/useCreateTenant';
import { usePlans } from '../hooks/usePlans';
import { overlay } from '@/lib/ui-colors';

const DEFAULTS: CreateTenantValues = {
  name: '',
  slug: '',
  domain: '',
  industry: '',
  planId: '',
  maxEmployees: '1',
  maxAdmins: '3',
  adminFirstName: '',
  adminLastName: '',
  adminEmail: '',
  adminPhone: '',
  temporaryPassword: '',
  requirePasswordReset: true,
};

const twoCol = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } };
const sectionTitle = { mb: 2, fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' } as const;

interface CreateTenantModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreateTenantModal({ open, onClose }: CreateTenantModalProps) {
  const toast = useToast();
  const { data: plans = [], isLoading: plansLoading } = usePlans();
  const mutation = useCreateTenant();
  const [showPassword, setShowPassword] = useState(false);
  const slugEdited = useRef(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CreateTenantValues>({
    resolver: zodResolver(createTenantSchema),
    defaultValues: DEFAULTS,
  });

  const handleClose = () => {
    reset(DEFAULTS);
    setShowPassword(false);
    slugEdited.current = false;
    mutation.reset();
    onClose();
  };

  const handleGenerate = () => {
    setValue('temporaryPassword', generatePassword(), { shouldValidate: true });
    setShowPassword(true);
  };

  const onSubmit = (values: CreateTenantValues) => {
    mutation.mutate(values, {
      onSuccess: () => {
        toast.success(`Tenant "${values.name}" created`);
        handleClose();
      },
    });
  };

  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }));

  return (
    <Modal open={open} onClose={handleClose} title="Create New Tenant">
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.5 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Typography sx={{ ...sectionTitle, mb: 0 }}>Tenant details</Typography>

        <Box sx={twoCol}>
          <Input
            dense
            label="Tenant / Company Name *"
            placeholder="e.g. Acme Corp"
            error={!!errors.name}
            helperText={errors.name?.message}
            {...register('name', {
              onChange: (e) => {
                if (!slugEdited.current) setValue('slug', slugify(e.target.value));
              },
            })}
          />
          <Input
            dense
            label="Slug *"
            placeholder="e.g. acme-corp"
            error={!!errors.slug}
            helperText={errors.slug?.message ?? 'Unique identifier for URLs and routing'}
            {...register('slug', { onChange: () => (slugEdited.current = true) })}
          />
        </Box>

        <Box sx={twoCol}>
          <Input
            dense
            label="Domain"
            placeholder="e.g. acme.com"
            error={!!errors.domain}
            helperText={errors.domain?.message ?? 'e.g. company.com (optional)'}
            {...register('domain')}
          />
          <Input
            dense
            label="Industry"
            placeholder="e.g. Information Technology"
            error={!!errors.industry}
            helperText={errors.industry?.message ?? 'Letters and words only'}
            {...register('industry')}
          />
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1.3fr 1fr 1fr' } }}>
          <Controller
            name="planId"
            control={control}
            render={({ field }) => (
              <Select
                dense
                label="Plan *"
                value={field.value ?? ''}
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
            helperText={errors.maxEmployees?.message ?? 'Employee limit'}
            {...register('maxEmployees')}
          />
          <Input
            dense
            label="Max Admins"
            type="number"
            error={!!errors.maxAdmins}
            helperText={errors.maxAdmins?.message ?? 'Standalone admin limit'}
            {...register('maxAdmins')}
          />
        </Box>

        <Divider />
        <Typography sx={{ ...sectionTitle, mb: 0 }}>Initial administrator</Typography>

        <Box sx={twoCol}>
          <Input
            dense
            label="Admin First Name *"
            placeholder="First name"
            error={!!errors.adminFirstName}
            helperText={errors.adminFirstName?.message}
            {...register('adminFirstName')}
          />
          <Input
            dense
            label="Admin Last Name *"
            placeholder="Last name"
            error={!!errors.adminLastName}
            helperText={errors.adminLastName?.message}
            {...register('adminLastName')}
          />
        </Box>

        <Box sx={twoCol}>
          <Input
            dense
            label="Admin Email *"
            type="email"
            placeholder="admin@acme.com"
            error={!!errors.adminEmail}
            helperText={errors.adminEmail?.message ?? 'Tenant admin login email'}
            {...register('adminEmail')}
          />
          <Input
            dense
            label="Admin Phone"
            placeholder="+91 9876543210"
            error={!!errors.adminPhone}
            helperText={errors.adminPhone?.message}
            {...register('adminPhone')}
          />
        </Box>

        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography component="label" htmlFor="tenant-password" sx={{ fontSize: 12, fontWeight: 500 }}>
              Temporary Password *
            </Typography>
            <MuiButton
              size="small"
              variant="text"
              onClick={handleGenerate}
              startIcon={<AutoAwesomeOutlinedIcon sx={{ fontSize: 16 }} />}
              sx={{ fontSize: 13 }}
            >
              Generate Password
            </MuiButton>
          </Box>
          <Input
            dense
            id="tenant-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter or generate temporary password"
            autoComplete="new-password"
            error={!!errors.temporaryPassword}
            helperText={
              errors.temporaryPassword?.message ??
              'Must contain min 8 chars with uppercase, lowercase, number, and special character.'
            }
            endAdornment={
              <IconButton
                edge="end"
                size="small"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                onMouseDown={(e) => e.preventDefault()}
              >
                {showPassword ? <VisibilityOffOutlinedIcon sx={{ fontSize: 18 }} /> : <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            }
            {...register('temporaryPassword')}
          />
        </Box>

        <Controller
          name="requirePasswordReset"
          control={control}
          render={({ field }) => (
            <Box sx={{ p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => overlay(t, 0.03) }}>
              <FormControlLabel
                sx={{ alignItems: 'flex-start', m: 0 }}
                control={<Checkbox size="small" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} sx={{ p: 0.5, mr: 1 }} />}
                label={
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Require password reset on first login</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      When checked, the tenant admin will be prompted to choose a permanent password immediately after
                      signing in with this temporary password.
                    </Typography>
                  </Box>
                }
              />
            </Box>
          )}
        />

        <Divider />
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
          <Button variant="outlined" color="inherit" onClick={handleClose} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Create Tenant
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}