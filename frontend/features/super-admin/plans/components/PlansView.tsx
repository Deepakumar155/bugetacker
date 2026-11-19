'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { usePlanList } from '../hooks/usePlanList';
import { useTogglePlanStatus } from '../hooks/useTogglePlanStatus';
import type { PlanItem } from '../types/plan.types';
import PlanStats from './PlanStats';
import PlansTable from './PlansTable';
import CreatePlanModal from './CreatePlanModal';

export default function PlansView() {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  const { data: plans = [], isLoading, isFetching, isError, refetch } = usePlanList();
  const toggle = useTogglePlanStatus();
  const togglingId = toggle.isPending ? (toggle.variables?.id ?? null) : null;

  const handleToggle = (plan: PlanItem) => {
    const next = !plan.isActive;
    toggle.mutate(
      { id: plan.id, isActive: next },
      {
        onSuccess: () => toast.success(`${plan.name} ${next ? 'activated' : 'deactivated'}`),
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Plan Configuration"
        subtitle="Manage subscription plans, pricing, and features"
        action={
          <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
            Create Plan
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <PlanStats plans={plans} loading={isLoading} />

        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load plans.
          </Alert>
        )}

        <PlansTable
          plans={plans}
          loading={isFetching}
          togglingId={togglingId}
          onToggleStatus={handleToggle}
          onEdit={() => toast.info('Edit plan: next step')}
        />
      </Box>

      <CreatePlanModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </PageContainer>
  );
}