import type { SvgIconComponent } from '@mui/icons-material';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import AttachMoneyOutlinedIcon from '@mui/icons-material/AttachMoneyOutlined';
import StorageOutlinedIcon from '@mui/icons-material/StorageOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import DnsOutlinedIcon from '@mui/icons-material/DnsOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

export const SIDEBAR_WIDTH = 288;
export const SIDEBAR_COLLAPSED_WIDTH = 76;
export const HEADER_HEIGHT = 67;

export interface NavItem {
  label: string;
  href: string;
  icon: SvgIconComponent;
}

export const SUPER_ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/super-admin/dashboard', icon: GridViewOutlinedIcon },
  { label: 'Tenants', href: '/super-admin/tenants', icon: ApartmentOutlinedIcon },
  { label: 'Plans', href: '/super-admin/plans', icon: CreditCardOutlinedIcon },
  // { label: 'Cost Analytics', href: '/super-admin/cost-analytics', icon: AttachMoneyOutlinedIcon },
  // { label: 'Tenant Isolation', href: '/super-admin/tenant-isolation', icon: StorageOutlinedIcon },
  // { label: 'Security', href: '/super-admin/security', icon: ShieldOutlinedIcon },
  // { label: 'API Gateway', href: '/super-admin/api-gateway', icon: DnsOutlinedIcon },
  // { label: 'Audit Logs', href: '/super-admin/audit-logs', icon: DescriptionOutlinedIcon },
];

export const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/admin/dashboard', icon: GridViewOutlinedIcon },
  // { label: 'Projects', href: '/admin/projects', icon: FolderOpenOutlinedIcon },
  // { label: 'Bugs', href: '/admin/bugs', icon: BugReportOutlinedIcon },
  // { label: 'Teams', href: '/admin/teams', icon: GroupsOutlinedIcon },
  // { label: 'Users', href: '/admin/users', icon: PeopleOutlinedIcon },
  // { label: 'Reports', href: '/admin/reports', icon: BarChartOutlinedIcon },
  // { label: 'Audit Logs', href: '/admin/audit-logs', icon: DescriptionOutlinedIcon },
  // { label: 'Settings', href: '/admin/settings', icon: SettingsOutlinedIcon },
];