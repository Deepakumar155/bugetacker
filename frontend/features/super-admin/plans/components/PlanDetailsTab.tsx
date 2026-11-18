'use client';

import { useRef } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import Input from '@/components/ui/Input/Input';
import { slugify } from '@/lib/utils';
import type { CreatePlanValues } from '../schemas/plan.schema';
import { overlay } from '@/lib/ui-colors';
const grid = (cols: string) => ({ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: cols } });

export default function PlanDetailsTab() {
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useFormContext<CreatePlanValues>();
  const codeEdited = useRef(false);

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={grid('1fr 1fr')}>
        <Input
          dense
          label="Plan Name *"
          placeholder="e.g. Professional"
          error={!!errors.name}
          helperText={errors.name?.message}
          {...register('name', {
            onChange: (e) => {
              if (!codeEdited.current) setValue('code', slugify(e.target.value).replace(/-/g, '_'));
            },
          })}
        />
        <Input
          dense
          label="Code *"
          placeholder="e.g. professional"
          error={!!errors.code}
          helperText={errors.code?.message}
          {...register('code', { onChange: () => (codeEdited.current = true) })}
        />
      </Box>

      <Input
        dense
        label="Description"
        placeholder="Plan description..."
        error={!!errors.description}
        helperText={errors.description?.message}
        {...register('description')}
      />

      <Box sx={grid('repeat(3, 1fr)')}>
        <Input
          dense
          label="Price / Employee / Month (INR)"
          type="number"
          error={!!errors.pricePerEmployee}
          helperText={errors.pricePerEmployee?.message}
          {...register('pricePerEmployee')}
        />
        <Input
          dense
          label="Base Price Monthly (INR)"
          type="number"
          error={!!errors.basePriceMonthly}
          helperText={errors.basePriceMonthly?.message}
          {...register('basePriceMonthly')}
        />
        <Input
          dense
          label="Base Price Yearly (INR)"
          type="number"
          error={!!errors.basePriceYearly}
          helperText={errors.basePriceYearly?.message}
          {...register('basePriceYearly')}
        />
      </Box>

      <Box sx={grid('repeat(4, 1fr)')}>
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
        <Input
          dense
          label="Trial Days"
          type="number"
          error={!!errors.trialDays}
          helperText={errors.trialDays?.message}
          {...register('trialDays')}
        />
        <Input
          dense
          label="Display Order"
          type="number"
          error={!!errors.displayOrder}
          helperText={errors.displayOrder?.message}
          {...register('displayOrder')}
        />
      </Box>

      <Box
        sx={{
          px: 2,
          py: 1,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 3,
          borderRadius: '10px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: (t) => overlay(t, 0.03),
        }}
      >
        <Controller
          name="isPopular"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Checkbox size="small" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />}
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <StarBorderOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
                  Most Popular
                </Box>
              }
            />
          )}
        />
        <Controller
          name="isCustom"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Checkbox size="small" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />}
              label={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <WorkspacePremiumOutlinedIcon sx={{ fontSize: 18, color: '#FBBF24' }} />
                  Custom (Enterprise)
                </Box>
              }
            />
          )}
        />
      </Box>
    </Box>
  );
}