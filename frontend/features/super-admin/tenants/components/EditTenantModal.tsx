
'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';

import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import Select from '@/components/ui/Select/Select';

import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';

import { editTenantSchema, type EditTenantValues } from '../schemas/edit-tenant.schema';
import { useUpdateTenant } from '../hooks/useUpdateTenant';
import { usePlans } from '../hooks/usePlans';
import { useTenantSubscription } from '../hooks/useTenantSubscription';

import {
  updateTenantSubscription,
  startTenantTrial,
  updateTenantSubscriptionStatus,
} from '@/api/subscriptions.api';

import { queryKeys } from '@/lib/query-keys';

import type { Tenant } from '../types/tenants.types';
import type {
  BillingCycle,
  BillingCurrency,
  TrialAction,
  SubscriptionStatus,
} from '../types/subscription.types';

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

const twoCol = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const BILLING_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'SAR', label: 'SAR' },
  { value: 'BHD', label: 'BHD' },
];

const TRIAL_ACTION_OPTIONS = [
  { value: 'pause_resume', label: 'Pause and resume after trial' },
  { value: 'cancel', label: 'Cancel after trial' },
];

const SUBSCRIPTION_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'suspended', label: 'Suspended' },
];

interface EditTenantModalProps {
  open: boolean;
  tenant: Tenant | null;
  onClose: () => void;
}

export default function EditTenantModal({
  open,
  tenant,
  onClose,
}: EditTenantModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState(0);

  const [billingCycle, setBillingCycle] =
    useState<BillingCycle>('monthly');

  const [currency, setCurrency] =
    useState<BillingCurrency>('INR');

  const [purchasedSeats, setPurchasedSeats] = useState('1');

  const [trialPlanId, setTrialPlanId] = useState('');
  const [trialDuration, setTrialDuration] = useState('14');

  const [trialAction, setTrialAction] =
    useState<TrialAction>('pause_resume');

  const { data: plans = [], isLoading: plansLoading } = usePlans();

  const mutation = useUpdateTenant();

  const subscriptionQuery = useTenantSubscription(
    tenant?.id ?? '',
    open && !!tenant,
  );

  const subscription = subscriptionQuery.data;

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

  useEffect(() => {
    if (open && tenant) {
      reset(toDefaults(tenant));
      mutation.reset();
      setTab(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tenant, reset]);

  useEffect(() => {
    if (!subscription) return;

    setBillingCycle(subscription.billing_cycle);
    setCurrency(subscription.currency);
    setPurchasedSeats(
      String(subscription.purchased_seats ?? tenant?.maxUsers ?? 1),
    );

    setTrialPlanId(subscription.plan_id ?? tenant?.planId ?? '');
    setTrialAction(subscription.trial_action ?? 'pause_resume');
  }, [subscription, tenant]);

  const handleClose = () => {
    mutation.reset();
    onClose();
  };

  const planOptions = plans.map((p) => ({
    value: p.id,
    label: p.name,
  }));

  if (tenant && !planOptions.some((o) => o.value === tenant.planId)) {
    planOptions.unshift({
      value: tenant.planId,
      label: tenant.planName,
    });
  }

  const handleTenantSubmit = (values: EditTenantValues) => {
    if (!tenant) return;

    if (Number(values.maxEmployees) < tenant.usersCount) {
      setError('maxEmployees', {
        message: `Already ${tenant.usersCount} users in this tenant`,
      });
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

  const saveBilling = async () => {
    if (!tenant) return;

    const selectedSeats = Number(purchasedSeats);

    if (!Number.isInteger(selectedSeats) || selectedSeats < tenant.usersCount) {
      toast.error(
        `Purchased seats cannot be less than current users (${tenant.usersCount})`,
      );
      return;
    }

    try {
      await updateTenantSubscription(tenant.id, {
        plan_id: tenant.planId,
        billing_cycle: billingCycle,
        currency,
        purchased_seats: selectedSeats,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.subscriptions.tenant(tenant.id),
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.tenants.all,
      });

      toast.success('Billing and subscription updated');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const [billingSaving, setBillingSaving] = useState(false);
  const [trialSaving, setTrialSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  const handleSaveBilling = async () => {
    setBillingSaving(true);
    try {
      await saveBilling();
    } finally {
      setBillingSaving(false);
    }
  };

  const handleStartTrial = async () => {
    if (!tenant) return;

    if (!trialPlanId) {
      toast.error('Please select a plan for the trial');
      return;
    }

    const duration = Number(trialDuration);

    if (!Number.isInteger(duration) || duration < 1 || duration > 365) {
      toast.error('Trial duration must be between 1 and 365 days');
      return;
    }

    const seats = Number(purchasedSeats);

    if (!Number.isInteger(seats) || seats < tenant.usersCount) {
      toast.error('Purchased seats cannot be less than current users');
      return;
    }

    setTrialSaving(true);

    try {
      await startTenantTrial(tenant.id, {
        plan_id: trialPlanId,
        duration_days: duration,
        trial_action: trialAction,
        billing_cycle: billingCycle,
        currency,
        purchased_seats: seats,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.subscriptions.tenant(tenant.id),
      });

      toast.success('Trial started successfully');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setTrialSaving(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!tenant) return;

    setStatusSaving(true);

    try {
      await updateTenantSubscriptionStatus(
        tenant.id,
        status as SubscriptionStatus,
      );

      await queryClient.invalidateQueries({
        queryKey: queryKeys.subscriptions.tenant(tenant.id),
      });

      toast.success('Subscription status updated');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setStatusSaving(false);
    }
  };

  const formatDate = (date: string | null | undefined) => {
    if (!date) return '—';

    return new Date(date).toLocaleDateString();
  };

  const formatAmount = (amount: number | string | null | undefined) => {
    const value = Number(amount ?? 0);

    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency,
      maximumFractionDigits: 2,
    }).format(value);
  };

  const detailItem = (label: string, value: string) => (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>
        {value}
      </Typography>
    </Box>
  );

  return (
    <Modal
      open={open && !!tenant}
      onClose={handleClose}
      title={`Edit Tenant — ${tenant?.name ?? ''}`}
      width={900}
    >
      <Box sx={{ display: 'grid', gap: 2.5 }}>
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Tenant Details" />
          <Tab label="Billing & Plan" />
        </Tabs>

        {tab === 0 && (
          <Box
            component="form"
            noValidate
            onSubmit={handleSubmit(handleTenantSubmit)}
            sx={{ display: 'grid', gap: 2.5 }}
          >
            {mutation.isError && (
              <Alert severity="error">
                {getErrorMessage(mutation.error)}
              </Alert>
            )}

            <Box sx={twoCol}>
              <Input
                dense
                label="Tenant Name *"
                error={!!errors.name}
                helperText={errors.name?.message}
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
                error={!!errors.adminPhone}
                helperText={errors.adminPhone?.message}
                {...register('adminPhone')}
              />
            </Box>

            <Box sx={twoCol}>
              <Input
                dense
                label="Industry"
                error={!!errors.industry}
                helperText={errors.industry?.message}
                {...register('industry')}
              />

              <Input
                dense
                label="Domain"
                error={!!errors.domain}
                helperText={errors.domain?.message}
                {...register('domain')}
              />
            </Box>

            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: {
                  xs: '1fr 1fr',
                  sm: '1.2fr 1fr 1fr 1fr',
                },
              }}
            >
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
                    onChange={field.onChange}
                    options={STATUS_OPTIONS}
                  />
                )}
              />
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={handleClose}
              >
                Cancel
              </Button>

              <Button type="submit" loading={mutation.isPending}>
                Save Details
              </Button>
            </Box>
          </Box>
        )}

        {tab === 1 && (
          <Box sx={{ display: 'grid', gap: 3 }}>
            {subscriptionQuery.isLoading && (
              <Alert severity="info">Loading subscription details...</Alert>
            )}

            {subscriptionQuery.isError && (
              <Alert severity="warning">
                {getErrorMessage(subscriptionQuery.error)}
                {' '}You can configure a subscription below.
              </Alert>
            )}

            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Billing Configuration
              </Typography>

              <Box sx={twoCol}>
                <Select
                  dense
                  label="Plan"
                  value={tenant?.planId ?? ''}
                  onChange={() => {
                    toast.error(
                      'Change the plan in Tenant Details and save it first.',
                    );
                  }}
                  options={planOptions}
                  disabled
                />

                <Select
                  dense
                  label="Billing Cycle"
                  value={billingCycle}
                  onChange={(v) => setBillingCycle(v as BillingCycle)}
                  options={BILLING_OPTIONS}
                />

                <Select
                  dense
                  label="Currency"
                  value={currency}
                  onChange={(v) => setCurrency(v as BillingCurrency)}
                  options={CURRENCY_OPTIONS}
                />

                <Input
                  dense
                  label="Purchased Seats"
                  type="number"
                  value={purchasedSeats}
                  onChange={(e) => setPurchasedSeats(e.target.value)}
                />
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button loading={billingSaving} onClick={handleSaveBilling}>
                  Save Billing Changes
                </Button>
              </Box>
            </Box>

            <Divider />

            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Subscription Details
              </Typography>

              {subscription ? (
                <>
                  <Box sx={twoCol}>
                    {detailItem('Plan', tenant?.planName ?? '—')}
                    {detailItem(
                      'Status',
                      subscription.subscription_status,
                    )}
                    {detailItem(
                      'Billing Cycle',
                      subscription.billing_cycle,
                    )}
                    {detailItem('Currency', subscription.currency)}
                    {detailItem(
                      'Paid Through',
                      formatDate(subscription.paid_through_date),
                    )}
                    {detailItem(
                      'Created Date',
                      formatDate(subscription.created_at),
                    )}
                    {detailItem(
                      'Purchased Seats',
                      String(subscription.purchased_seats ?? 0),
                    )}
                    {detailItem(
                      'Seats in Use',
                      String(tenant?.usersCount ?? 0),
                    )}
                    {detailItem(
                      'Payment Status',
                      subscription.payment_status,
                    )}
                    {detailItem(
                      'Outstanding Amount',
                      formatAmount(subscription.outstanding_amount),
                    )}
                    {detailItem(
                      'Lifetime Paid',
                      formatAmount(subscription.lifetime_paid),
                    )}
                    {detailItem(
                      'Next Billing Date',
                      formatDate(subscription.next_billing_date),
                    )}
                  </Box>

                  <Divider />

                  <Typography fontWeight={600}>
                    Subscription Status
                  </Typography>

                  <Box sx={twoCol}>
                    <Select
                      dense
                      label="Change Status"
                      value={subscription.subscription_status}
                      onChange={handleStatusChange}
                      options={SUBSCRIPTION_STATUS_OPTIONS}
                      disabled={statusSaving}
                    />
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Chip
                        label={subscription.payment_status}
                        color={
                          subscription.payment_status === 'paid'
                            ? 'success'
                            : 'warning'
                        }
                      />
                    </Box>
                  </Box>
                </>
              ) : (
                <Alert severity="info">
                  No subscription has been configured for this tenant yet.
                </Alert>
              )}
            </Box>

            <Divider />

            <Box sx={{ display: 'grid', gap: 2 }}>
              <Typography fontWeight={700}>
                Start Trial
              </Typography>

              <Box sx={twoCol}>
                <Select
                  dense
                  label="Trial Plan"
                  value={trialPlanId}
                  onChange={setTrialPlanId}
                  options={planOptions}
                  placeholder="Select plan"
                />

                <Input
                  dense
                  label="Trial Duration (Days)"
                  type="number"
                  value={trialDuration}
                  onChange={(e) => setTrialDuration(e.target.value)}
                />

                <Select
                  dense
                  label="After Trial"
                  value={trialAction}
                  onChange={(v) => setTrialAction(v as TrialAction)}
                  options={TRIAL_ACTION_OPTIONS}
                />
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  loading={trialSaving}
                  onClick={handleStartTrial}
                >
                  Start Trial
                </Button>
              </Box>

              {subscription?.trial_end_date && (
                <Alert severity="info">
                  Trial ends on {formatDate(subscription.trial_end_date)}.
                </Alert>
              )}
            </Box>

            <Divider />

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={handleClose}
              >
                Close
              </Button>
            </Box>
          </Box>
        )}
      </Box>
    </Modal>
  );
}
