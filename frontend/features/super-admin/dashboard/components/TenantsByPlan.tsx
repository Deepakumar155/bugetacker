'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import Card from '@/components/ui/Card/Card';
import { overlay } from '@/lib/ui-colors';
import type { PlanCount } from '@/features/super-admin/tenants/types/tenants.types';

export default function TenantsByPlan({ plans }: { plans: PlanCount[] }) {
  return (
    <Card sx={{ p: 3.5 }}>
      <Typography sx={{ mb: 2.5, fontSize: 18, fontWeight: 600 }}>Tenants by Plan</Typography>

      {plans.length === 0 ? (
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>No tenants yet.</Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
          {plans.map((plan) => (
            <Box
              key={plan.name}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 2.25,
                py: 1.5,
                borderRadius: '10px',
                bgcolor: (t) => overlay(t, 0.04),
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography sx={{ fontSize: 15 }}>{plan.name}</Typography>
              <Box
                sx={{
                  minWidth: 30,
                  height: 30,
                  px: 0.75,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: '15px',
                  fontSize: 13,
                  fontWeight: 600,
                  color: (t) => t.palette.accent,
                  bgcolor: alpha('#6366F1', 0.2),
                }}
              >
                {plan.count}
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Card>
  );
}