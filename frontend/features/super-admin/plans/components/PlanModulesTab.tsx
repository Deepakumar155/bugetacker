'use client';

import { Controller, useFormContext } from 'react-hook-form';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Typography from '@mui/material/Typography';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import { ALL_MODULE_KEYS, PLAN_MODULES } from '@/config/plan-modules';
import type { CreatePlanValues } from '../schemas/plan.schema';
import { overlay } from '@/lib/ui-colors';


export default function PlanModulesTab() {
  const {
    control,
    formState: { errors },
  } = useFormContext<CreatePlanValues>();

  return (
    <Controller
      name="modules"
      control={control}
      render={({ field }) => {
        const all = field.value.length === PLAN_MODULES.length;

        const toggle = (key: string, checked: boolean) => {
          const next = checked ? [...field.value, key] : field.value.filter((k) => k !== key);
          field.onChange(ALL_MODULE_KEYS.filter((k) => next.includes(k))); // catalog order maintain
        };

        return (
          <Box sx={{ p: 2.5, borderRadius: '12px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => overlay(t, 0.03) }}>
            <Box sx={{ pb: 2, mb: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Box>
                <Typography sx={{ fontSize: 15, fontWeight: 600 }}>Included Modules &amp; Entitlements</Typography>
                <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                  Tenants subscribed to this plan will automatically inherit access to these modules.
                </Typography>
              </Box>
              <FormControlLabel
                sx={{ m: 0, px: 1.25, py: 0.25, borderRadius: '8px', border: '1px solid', borderColor: 'primary.main' }}
                control={<Checkbox size="small" checked={all} onChange={(e) => field.onChange(e.target.checked ? ALL_MODULE_KEYS : [])} />}
                label={<Typography sx={{ fontSize: 13, fontWeight: 600, color: 'primary.main' }}>Full Suite (All Modules)</Typography>}
              />
            </Box>

            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
              {PLAN_MODULES.map((m) => (
                <CheckboxCard
                  key={m.key}
                  title={m.label}
                  description={m.description}
                  checked={field.value.includes(m.key)}
                  onChange={(checked) => toggle(m.key, checked)}
                />
              ))}
            </Box>

            {errors.modules && (
              <Typography sx={{ mt: 1.5, fontSize: 13, color: 'error.main' }}>{errors.modules.message}</Typography>
            )}
          </Box>
        );
      }}
    />
  );
}