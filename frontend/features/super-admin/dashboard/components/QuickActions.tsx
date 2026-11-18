import Box from '@mui/material/Box';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import ActionCard from '@/components/ui/ActionCard/ActionCard';
import { ROUTES } from '@/lib/constants';

export default function QuickActions() {
  return (
    <Box sx={{ display: 'grid', gap: 2.25, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
      <ActionCard
        title="Manage Tenants"
        description="View, edit, and manage all tenants"
        href={ROUTES.superAdmin.tenants}
        icon={ApartmentOutlinedIcon}
        tone="indigo"
      />
      <ActionCard
        title="Configure Plans"
        description="Manage subscription plans and pricing"
        href={ROUTES.superAdmin.plans}
        icon={CreditCardOutlinedIcon}
        tone="green"
      />
    </Box>
  );
}