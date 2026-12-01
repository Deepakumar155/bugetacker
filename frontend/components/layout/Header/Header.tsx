'use client';

import { useState, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Badge from '@mui/material/Badge';
import { alpha, useTheme } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import SearchIcon from '@mui/icons-material/Search';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import AppsOutlinedIcon from '@mui/icons-material/AppsOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import AddIcon from '@mui/icons-material/Add';
import BugReportOutlinedIcon from '@mui/icons-material/BugReportOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { HEADER_HEIGHT } from '@/config/navigation';
import { useColorMode } from '@/providers/DashboardThemeProvider';
import { getInitials } from '@/lib/utils';
import { useProject } from '@/features/admin/projects/hooks/useProject';

interface QuickCreateAccess {
  issue?: boolean;
  project?: boolean;
  team?: boolean;
  time?: boolean;
}

interface HeaderProps {
  userName: string;
  userEmail?: string;
  userRole: string;
  onMenuClick: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
  externalLink?: { label: string; href: string };
  quickCreateAccess?: QuickCreateAccess;
}

export default function Header({
  userName,
  userEmail,
  userRole,
  onMenuClick,
  onLogout,
  loggingOut = false,
  externalLink,
  quickCreateAccess,
}: HeaderProps) {
  const pathname = usePathname();
  const isSuperAdmin = pathname.startsWith('/super-admin');
  const allowIssue = quickCreateAccess?.issue ?? true;
  const allowTime = quickCreateAccess?.time ?? true;
  const allowProject = quickCreateAccess?.project ?? true;
  const allowTeam = quickCreateAccess?.team ?? true;
  const hasQuickCreate = isSuperAdmin || allowIssue || allowTime || allowProject || allowTeam;
  const router = useRouter();
  const { mode, toggleMode } = useColorMode();
  const theme = useTheme();
  const isDark = mode === 'dark';
  const projectId = pathname.match(/\/projects\/([^/]+)$/)?.[1];
  const { data: project } = useProject(projectId && projectId !== 'new' ? projectId : null);

  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [createAnchorEl, setCreateAnchorEl] = useState<HTMLElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Extract page title from pathname for breadcrumb
  const { pageTitle, tenantSlug } = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) return { pageTitle: 'Dashboard', tenantSlug: '' };

    const last = segments[segments.length - 1];
    let slug = '';
    if (segments[0] !== 'super-admin' && segments[0] !== 'login') {
      slug = segments[0];
    }

    const titleMap: Record<string, string> = {
      dashboard: 'Dashboard',
      projects: 'Projects',
      issues: 'Issues & Bugs',
      timesheet: 'Timesheet',
      'test-management': 'Test Management',
      teams: 'Teams',
      users: 'Users',
      roles: 'Roles & Permissions',
      approvals: 'Approvals',
      settings: 'Settings',
      tenants: 'Tenants',
      'demo-users': 'Demo Logins',
      plans: 'Plans',
      'audit-logs': 'Audit Logs',
    };

    return {
      pageTitle:
        project?.name ||
        (projectId && projectId !== 'new'
          ? 'Project'
          : titleMap[last] || last.charAt(0).toUpperCase() + last.slice(1)),
      tenantSlug: slug,
    };
  }, [pathname, project?.name, projectId]);

  const handleQuickCreate = (targetPath: string) => {
    setCreateAnchorEl(null);
    if (isSuperAdmin) {
      router.push(`/super-admin/${targetPath}`);
      return;
    }
    if (tenantSlug) {
      router.push(`/${tenantSlug}/${targetPath}`);
    }
  };

  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        height: HEADER_HEIGHT,
        flexShrink: 0,
        px: { xs: 2, md: 3 },
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: (t) => t.palette.chrome,
        borderBottom: '1px solid',
        borderColor: 'divider',
        gap: 2,
      }}
    >
      {/* 1. LEFT: MOBILE TOGGLE & BREADCRUMBS */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 200 }}>
        <IconButton
          onClick={onMenuClick}
          aria-label="Open menu"
          sx={{ display: { md: 'none' }, color: 'text.secondary', p: 0.75 }}
        >
          <MenuIcon />
        </IconButton>

        <Breadcrumbs
          separator={<NavigateNextIcon sx={{ fontSize: 16, color: 'text.disabled' }} />}
          aria-label="breadcrumb"
          sx={{ display: { xs: 'none', sm: 'flex' } }}
        >
          <Link
            href={tenantSlug ? `/${tenantSlug}/dashboard` : '/super-admin/dashboard'}
            style={{ textDecoration: 'none' }}
          >
            <Typography
              sx={{
                fontSize: 13,
                fontWeight: 500,
                color: 'text.secondary',
                '&:hover': { color: 'text.primary' },
              }}
            >
              Home
            </Typography>
          </Link>
          <Typography
            sx={{
              fontSize: 13,
              fontWeight: 700,
              color: isDark ? '#F1F5F9' : '#0F172A',
            }}
          >
            {pageTitle}
          </Typography>
        </Breadcrumbs>
      </Box>

      {/* 2. CENTER: GLOBAL SEARCH (OMNIBOX) */}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flex: 1,
          maxWidth: 420,
          mx: 'auto',
        }}
      >
        <TextField
          size="small"
          fullWidth
          placeholder={
            isSuperAdmin
              ? 'Search tenants, demo logins, plans...'
              : 'Search issues, bugs, projects, teams...'
          }
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <Box
                    component="span"
                    sx={{
                      fontSize: 11,
                      fontWeight: 600,
                      px: 0.75,
                      py: 0.25,
                      borderRadius: '5px',
                      bgcolor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                      border: '1px solid',
                      borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0',
                      color: 'text.secondary',
                    }}
                  >
                    ⌘K
                  </Box>
                </InputAdornment>
              ),
            },
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              height: 38,
              fontSize: 13,
              borderRadius: '10px',
              bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC',
              '& fieldset': {
                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
              },
              '&:hover fieldset': {
                borderColor: 'primary.main',
              },
            },
          }}
        />
      </Box>

      {/* 3. RIGHT: ACTION CONTROLS */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        {/* + Create Button with Dropdown */}
        {hasQuickCreate && (
          <>
            <Button
              variant="contained"
              onClick={(e) => setCreateAnchorEl(e.currentTarget)}
              endIcon={<KeyboardArrowDownIcon sx={{ fontSize: 16 }} />}
              sx={{
                bgcolor: '#0284C7',
                '&:hover': { bgcolor: '#0369A1' },
                borderRadius: '9px',
                textTransform: 'none',
                fontSize: 13,
                fontWeight: 700,
                py: 0.75,
                px: 1.75,
                boxShadow: 'none',
              }}
            >
              + Create
            </Button>

            {/* Create Dropdown Menu */}
            <Menu
              anchorEl={createAnchorEl}
              open={Boolean(createAnchorEl)}
              onClose={() => setCreateAnchorEl(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{
                paper: {
                  sx: {
                    mt: 1,
                    minWidth: 200,
                    borderRadius: '12px',
                    border: '1px solid',
                    borderColor: 'divider',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                  },
                },
              }}
            >
              {isSuperAdmin && (
                <MenuItem onClick={() => handleQuickCreate('tenants')}>
                  <ListItemIcon>
                    <ApartmentOutlinedIcon fontSize="small" sx={{ color: 'primary.main' }} />
                  </ListItemIcon>
                  New Tenant
                </MenuItem>
              )}
              {isSuperAdmin && (
                <MenuItem onClick={() => handleQuickCreate('demo-users')}>
                  <ListItemIcon>
                    <TimerOutlinedIcon fontSize="small" sx={{ color: 'warning.main' }} />
                  </ListItemIcon>
                  New Demo Login
                </MenuItem>
              )}
              {isSuperAdmin && (
                <MenuItem onClick={() => handleQuickCreate('plans')}>
                  <ListItemIcon>
                    <CreditCardOutlinedIcon fontSize="small" sx={{ color: 'success.main' }} />
                  </ListItemIcon>
                  New Plan
                </MenuItem>
              )}
              {!isSuperAdmin && allowIssue && (
                <MenuItem onClick={() => handleQuickCreate('issues')}>
                  <ListItemIcon>
                    <BugReportOutlinedIcon fontSize="small" sx={{ color: 'error.main' }} />
                  </ListItemIcon>
                  New Bug / Issue
                </MenuItem>
              )}
              {!isSuperAdmin && allowTime && (
                <MenuItem onClick={() => handleQuickCreate('timesheet')}>
                  <ListItemIcon>
                    <AccessTimeOutlinedIcon fontSize="small" sx={{ color: 'primary.main' }} />
                  </ListItemIcon>
                  Log Time
                </MenuItem>
              )}
              {!isSuperAdmin && allowProject && (
                <MenuItem onClick={() => handleQuickCreate('projects')}>
                  <ListItemIcon>
                    <FolderOpenOutlinedIcon fontSize="small" sx={{ color: 'warning.main' }} />
                  </ListItemIcon>
                  New Project
                </MenuItem>
              )}
              {!isSuperAdmin && allowTeam && (
                <MenuItem onClick={() => handleQuickCreate('teams')}>
                  <ListItemIcon>
                    <GroupsOutlinedIcon fontSize="small" sx={{ color: 'secondary.main' }} />
                  </ListItemIcon>
                  New Team
                </MenuItem>
              )}
            </Menu>
          </>
        )}

        {externalLink && (
          <Button
            href={externalLink.href}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<OpenInNewOutlinedIcon sx={{ fontSize: 16 }} />}
            sx={{
              display: { xs: 'none', sm: 'inline-flex' },
              color: 'text.secondary',
              fontWeight: 500,
              fontSize: 13,
            }}
          >
            {externalLink.label}
          </Button>
        )}

        {/* Theme Toggle */}
        <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
          <IconButton
            onClick={toggleMode}
            aria-label="Toggle theme"
            sx={{ color: 'text.secondary', p: 0.75 }}
          >
            {isDark ? <LightModeOutlinedIcon sx={{ fontSize: 20 }} /> : <DarkModeOutlinedIcon sx={{ fontSize: 20 }} />}
          </IconButton>
        </Tooltip>

        {/* Notifications Icon with Badge */}
        <Tooltip title="Notifications">
          <IconButton aria-label="Notifications" sx={{ color: 'text.secondary', p: 0.75 }}>
            <Badge color="error" variant="dot">
              <NotificationsNoneOutlinedIcon sx={{ fontSize: 20 }} />
            </Badge>
          </IconButton>
        </Tooltip>

        {/* User Avatar Chip (click -> dropdown) */}
        <ButtonBase
          onClick={(e) => setAnchorEl(e.currentTarget)}
          aria-haspopup="true"
          aria-expanded={Boolean(anchorEl)}
          sx={{
            p: 0.25,
            borderRadius: '50%',
          }}
        >
          <Avatar
            sx={{
              width: 32,
              height: 32,
              bgcolor: '#0EA5E9',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {getInitials(userName)}
          </Avatar>
        </ButtonBase>

        {/* App Launcher Grid Icon */}
        <Tooltip title="Apps & Tools">
          <IconButton sx={{ color: 'text.secondary', p: 0.75 }}>
            <AppsOutlinedIcon sx={{ fontSize: 20 }} />
          </IconButton>
        </Tooltip>

        {/* Profile Dropdown Menu */}
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={() => setAnchorEl(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{
            paper: {
              sx: {
                mt: 1,
                minWidth: 260,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.2)',
              },
            },
          }}
        >
          <Box sx={{ px: 2.5, py: 1.75 }}>
            <Typography sx={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.3 }}>
              {userName}
            </Typography>
            {userEmail && (
              <Typography sx={{ mt: 0.25, fontSize: 12, color: 'text.secondary' }}>
                {userEmail}
              </Typography>
            )}
            <Typography
              sx={{
                mt: 0.5,
                fontSize: 11,
                fontWeight: 600,
                color: 'primary.main',
              }}
            >
              {userRole}
            </Typography>
          </Box>

          <Divider />

          <MenuItem
            disabled={loggingOut}
            onClick={() => {
              setAnchorEl(null);
              onLogout();
            }}
            sx={{
              px: 2.5,
              py: 1.25,
              fontSize: 14,
              color: 'error.main',
              '&:hover': {
                bgcolor: (t) =>
                  t.palette.mode === 'dark' ? 'rgba(251,113,133,0.10)' : 'rgba(225,29,72,0.08)',
              },
            }}
          >
            <ListItemIcon sx={{ color: 'inherit', minWidth: 32 }}>
              <LogoutOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Sign Out
          </MenuItem>
        </Menu>
      </Box>
    </Box>
  );
}
