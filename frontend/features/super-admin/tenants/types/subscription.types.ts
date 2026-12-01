export type BillingCycle = 'monthly' | 'yearly';

export type BillingCurrency = 'INR' | 'USD' | 'SAR' | 'BHD';

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'paused'
  | 'cancelled'
  | 'expired'
  | 'suspended';

export type PaymentStatus =
  | 'paid'
  | 'pending'
  | 'overdue'
  | 'failed'
  | 'refunded';

export type TrialAction = 'pause_resume' | 'cancel';

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  plan_id: string | null;
  billing_cycle: BillingCycle;
  currency: BillingCurrency;
  purchased_seats: number | null;
  subscription_status: SubscriptionStatus;
  payment_status: PaymentStatus;
  trial_start_date: string | null;
  trial_end_date: string | null;
  trial_action: TrialAction | null;
  subscription_start_date: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  next_billing_date: string | null;
  paid_through_date: string | null;
  outstanding_amount: number;
  lifetime_paid: number;
  created_at: string;
  updated_at: string;
}

export interface UpdateSubscriptionRequest {
  plan_id: string;
  billing_cycle: BillingCycle;
  currency: BillingCurrency;
  purchased_seats: number;
}

export interface CreateTrialRequest {
  plan_id: string;
  duration_days: number;
  trial_action: TrialAction;
  billing_cycle: BillingCycle;
  currency: BillingCurrency;
  purchased_seats: number;
}