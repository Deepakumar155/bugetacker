'use client';

import Box from '@mui/material/Box';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined';
import StatCard from '@/components/data-display/StatCard/StatCard';
import type { PlanItem } from '../types/plan.types';

interface PlanStatsProps {
  plans: PlanItem[];
  loading: boolean;
}

export default function PlanStats({ plans, loading }: PlanStatsProps) {
  const show = (v: number | string) => (loading ? '–' : v);
  const featured = plans.find((p) => p.isPopular)?.name ?? '-';

  return (
    <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
      <StatCard labelFirst label="Total Plans" value={show(plans.length)} icon={CreditCardOutlinedIcon} tone="cyan" />
      <StatCard labelFirst label="Active" value={show(plans.filter((p) => p.isActive).length)} icon={CheckOutlinedIcon} tone="green" />
      <StatCard labelFirst label="Custom" value={show(plans.filter((p) => p.isCustom).length)} icon={WorkspacePremiumOutlinedIcon} tone="amber" />
      <StatCard labelFirst label="Featured" value={show(featured)} icon={StarBorderOutlinedIcon} tone="blue" />
    </Box>
  );
}