import type { SvgIconComponent } from '@mui/icons-material';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { tenantRoute } from '@/lib/tenant-path';
import { PERMISSIONS } from '@/lib/permissions';

export const SIDEBAR_WIDTH = 270;
export const SIDEBAR_COLLAPSED_WIDTH = 76;
export const HEADER_HEIGHT = 64;

export type HubType = 'all' | 'my_hub' | 'admin';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: SvgIconComponent;
  category: string;
  hubs: HubType[];
  defaultFavorite?: boolean;
  requiredPermissions?: readonly string[];
}

export const SUPER_ADMIN_NAV: NavItem[] = [
  {
    id: 'sa-dashboard',
    label: 'Dashboard',
    href: '/super-admin/dashboard',
    icon: GridViewOutlinedIcon,
    category: 'MAIN',
    hubs: ['all', 'my_hub', 'admin'],
  },
  {
    id: 'sa-tenants',
    label: 'Tenants',
    href: '/super-admin/tenants',
    icon: ApartmentOutlinedIcon,
    category: 'PLATFORM MANAGEMENT',
    hubs: ['all', 'admin'],
  },
  {
    id: 'sa-demo-users',
    label: 'Demo Logins',
    href: '/super-admin/demo-users',
    icon: TimerOutlinedIcon,
    category: 'PLATFORM MANAGEMENT',
    hubs: ['all', 'admin'],
  },
  {
    id: 'sa-plans',
    label: 'Plans',
    href: '/super-admin/plans',
    icon: CreditCardOutlinedIcon,
    category: 'PLATFORM MANAGEMENT',
    hubs: ['all', 'admin'],
  },
  {
    id: 'sa-audit-logs',
    label: 'Audit Logs',
    href: '/super-admin/audit-logs',
    icon: HistoryOutlinedIcon,
    category: 'PLATFORM MANAGEMENT',
    hubs: ['all', 'admin'],
  },
];

export const getAdminNav = (slug: string): NavItem[] => [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: tenantRoute(slug, 'dashboard'),
    icon: GridViewOutlinedIcon,
    category: 'MAIN',
    hubs: ['all', 'my_hub', 'admin'],
  },
  {
    id: 'projects',
    label: 'Projects',
    href: tenantRoute(slug, 'projects'),
    icon: FolderOpenOutlinedIcon,
    category: 'WORK & DELIVERY',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.projectsView,
  },
  {
    id: 'issues',
    label: 'Issues & Bugs',
    href: tenantRoute(slug, 'issues'),
    icon: BugReportOutlinedIcon,
    category: 'WORK & DELIVERY',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.issuesView,
  },
  {
    id: 'timesheet',
    label: 'Timesheet',
    href: tenantRoute(slug, 'timesheet'),
    icon: AccessTimeOutlinedIcon,
    category: 'WORK & DELIVERY',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.timesheetsView,
  },
  {
    id: 'test-management',
    label: 'Test Management',
    href: tenantRoute(slug, 'test-management'),
    icon: TaskAltOutlinedIcon,
    category: 'WORK & DELIVERY',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: [...PERMISSIONS.testCasesView, ...PERMISSIONS.testRunsView],
  },
  {
    id: 'teams',
    label: 'Teams',
    href: tenantRoute(slug, 'teams'),
    icon: GroupsOutlinedIcon,
    category: 'PEOPLE & TEAMS',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.teamsView,
  },
  {
    id: 'users',
    label: 'Users',
    href: tenantRoute(slug, 'users'),
    icon: PeopleOutlinedIcon,
    category: 'PEOPLE & TEAMS',
    hubs: ['all', 'admin'],
    requiredPermissions: PERMISSIONS.usersView,
  },
  {
    id: 'roles',
    label: 'Roles & Permissions',
    href: tenantRoute(slug, 'roles'),
    icon: ShieldOutlinedIcon,
    category: 'GOVERNANCE & ADMIN',
    hubs: ['all', 'admin'],
    requiredPermissions: PERMISSIONS.rolesView,
  },
  {
    id: 'approvals',
    label: 'Approvals',
    href: tenantRoute(slug, 'approvals'),
    icon: VerifiedOutlinedIcon,
    category: 'GOVERNANCE & ADMIN',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.approvalsView,
  },
  {
    id: 'settings',
    label: 'Settings',
    href: tenantRoute(slug, 'settings'),
    icon: SettingsOutlinedIcon,
    category: 'GOVERNANCE & ADMIN',
    hubs: ['all', 'admin'],
    requiredPermissions: PERMISSIONS.settingsView,
  },
  {
    id: 'audit-logs',
    label: 'Audit Logs',
    href: tenantRoute(slug, 'audit-logs'),
    icon: HistoryOutlinedIcon,
    category: 'GOVERNANCE & ADMIN',
    hubs: ['all', 'admin'],
    requiredPermissions: PERMISSIONS.auditLogsView,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    href: tenantRoute(slug, 'analytics'),
    icon: BarChartOutlinedIcon,
    category: 'INSIGHT',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.analyticsView,
  },
  {
    id: 'reports',
    label: 'Reports',
    href: tenantRoute(slug, 'reports'),
    icon: DescriptionOutlinedIcon,
    category: 'INSIGHT',
    hubs: ['all', 'my_hub', 'admin'],
    requiredPermissions: PERMISSIONS.analyticsView,
  },
];
