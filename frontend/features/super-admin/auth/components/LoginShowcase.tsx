import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import AuthShowcase, { type ShowcaseContent } from '@/components/auth/AuthShowcase';

const CONTENT: ShowcaseContent = {
  headingTop: 'Platform',
  headingAccent: 'Administration.',
  description: 'Manage tenants, configure plans, and oversee the entire INAI Bug Tracker platform from here.',
  windowLabel: 'PLATFORM ADMIN',
  stats: [
    { value: '12', label: 'Tenants' },
    { value: '248', label: 'Users' },
    { value: '4', label: 'Plans' },
  ],
  rows: [
    { label: 'Inai Technologies', badge: 'Active' },
    { label: 'Acme Corp', badge: 'Active' },
    { label: 'TechStart Inc', badge: 'Active' },
  ],
  features: [
    { icon: ApartmentOutlinedIcon, title: 'Multi-Tenant Management', hint: 'Full control' },
    { icon: CreditCardOutlinedIcon, title: 'Plan Configuration', hint: 'Pricing & features' },
    { icon: ShieldOutlinedIcon, title: 'Platform Security', hint: 'Access control' },
  ],
};

export default function LoginShowcase() {
  return <AuthShowcase content={CONTENT} />;
}