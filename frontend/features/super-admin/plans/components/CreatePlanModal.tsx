'use client';

import { useState } from 'react';
import { FormProvider, useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Button from '@/components/ui/Button/Button';
import Modal from '@/components/ui/Modal/Modal';
import Tabs from '@/components/ui/Tabs/Tabs';
import { useToast } from '@/components/feedback/Toast/Toast';
import { ALL_MODULE_KEYS, PLAN_MODULES } from '@/config/plan-modules';
import { getErrorMessage } from '@/lib/axios';
import { createPlanSchema, type CreatePlanValues } from '../schemas/plan.schema';
import { useCreatePlan } from '../hooks/useCreatePlan';
import PlanDetailsTab from './PlanDetailsTab';
import PlanModulesTab from './PlanModulesTab';

type PlanTab = 'details' | 'modules';

const DEFAULTS: CreatePlanValues = {
  name: '',
  code: '',
  description: '',
  pricePerEmployee: '0',
  basePriceMonthly: '0',
  basePriceYearly: '0',
  maxEmployees: '25',
  maxAdmins: '3',
  trialDays: '0',
  displayOrder: '0',
  isPopular: false,
  isCustom: false,
  modules: ALL_MODULE_KEYS,
};

interface CreatePlanModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CreatePlanModal({ open, onClose }: CreatePlanModalProps) {
  const toast = useToast();
  const mutation = useCreatePlan();
  const [tab, setTab] = useState<PlanTab>('details');

  const methods = useForm<CreatePlanValues>({
    resolver: zodResolver(createPlanSchema),
    defaultValues: DEFAULTS,
  });

  const modules = methods.watch('modules');
  const modulesLabel = modules.length === PLAN_MODULES.length ? 'All' : String(modules.length);

  const handleClose = () => {
    methods.reset(DEFAULTS);
    setTab('details');
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: CreatePlanValues) => {
    mutation.mutate(values, {
      onSuccess: () => {
        toast.success(`Plan "${values.name}" created`);
        handleClose();
      },
    });
  };

  // Validation fail aana, error irukkura tab-ku thaanaa pogum
  const onInvalid = (errors: FieldErrors<CreatePlanValues>) => {
    const hasDetailErrors = Object.keys(errors).some((k) => k !== 'modules');
    setTab(hasDetailErrors ? 'details' : 'modules');
  };

  return (
    <Modal open={open} onClose={handleClose} title="Create New Plan" width={780}>
      <FormProvider {...methods}>
        <Box component="form" noValidate onSubmit={methods.handleSubmit(onSubmit, onInvalid)} sx={{ display: 'grid', gap: 2.5 }}>
          {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'details', label: 'Details & Pricing' },
              { value: 'modules', label: `Modules (${modulesLabel})` },
            ]}
          />

          {/* Rendum mounted-a irukkum, hide mattum, so values/validation maaraadhu */}
          <Box sx={{ display: tab === 'details' ? 'block' : 'none' }}>
            <PlanDetailsTab />
          </Box>
          <Box sx={{ display: tab === 'modules' ? 'block' : 'none' }}>
            <PlanModulesTab />
          </Box>

          <Divider />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
            <Button variant="outlined" color="inherit" onClick={handleClose} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
              Create Plan
            </Button>
          </Box>
        </Box>
      </FormProvider>
    </Modal>
  );
}