'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { HEADER_HEIGHT, SIDEBAR_COLLAPSED_WIDTH, SIDEBAR_WIDTH, type NavItem } from '@/config/navigation';
import { overlay } from '@/lib/ui-colors';

interface SidebarProps {
  items: NavItem[];
  badge: string; // "PLATFORM ADMIN" / "TENANT ADMIN"
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

interface BodyProps {
  items: NavItem[];
  badge: string;
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}

function SidebarBody({ items, badge, collapsed, onToggle, onNavigate }: BodyProps) {
  const pathname = usePathname();
  const isDark = useTheme().palette.mode === 'dark';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box
        sx={{
          height: HEADER_HEIGHT,
          flexShrink: 0,
          px: collapsed ? 0 : 2.5,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: collapsed ? 'center' : 'flex-start',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {collapsed ? (
          <Box
            sx={{
              width: 36,
              height: 36,
              display: 'grid',
              placeItems: 'center',
              borderRadius: '10px',
              bgcolor: (t) => alpha(t.palette.accent, 0.15),
              color: (t) => t.palette.accent,
              fontWeight: 700,
            }}
          >
            I
          </Box>
        ) : (
          <>
            <Image
              src={isDark ? '/images/logo-white.svg' : '/images/logo.svg'}
              alt="INAI Sapiens"
              width={150}
              height={32}
              priority
            />
            <Box
              sx={{
                mt: 0.5,
                px: 1,
                py: 0.25,
                borderRadius: '4px',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: 0.5,
                color: (t) => t.palette.accent,
                bgcolor: alpha('#6366F1', 0.12),
                border: '1px solid',
                borderColor: alpha('#6366F1', 0.3),
              }}
            >
              {badge}
            </Box>
          </>
        )}
      </Box>

      <Box component="nav" sx={{ flex: 1, p: 1.25, display: 'grid', gap: 0.5, alignContent: 'start', overflowY: 'auto' }}>
        {items.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Tooltip key={href} title={collapsed ? label : ''} placement="right">
              <Box
                component={Link}
                href={href}
                onClick={onNavigate}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  gap: 1.75,
                  height: 44,
                  px: collapsed ? 0 : 1.75,
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: active ? alpha('#6366F1', 0.4) : 'transparent',
                  bgcolor: active ? alpha('#6366F1', 0.14) : 'transparent',
                  color: (t) => (active ? t.palette.accent : t.palette.text.secondary),
                  textDecoration: 'none',
                  whiteSpace: 'nowrap',
                  '&:hover': {
                    bgcolor: (t) => (active ? alpha('#6366F1', 0.14) : overlay(t, 0.05)),
                    color: (t) => (active ? t.palette.accent : t.palette.text.primary),
                  },
                }}
              >
                <Icon sx={{ fontSize: 22 }} />
                {!collapsed && (
                  <Typography component="span" sx={{ fontSize: 15, fontWeight: 500, color: 'inherit' }}>
                    {label}
                  </Typography>
                )}
              </Box>
            </Tooltip>
          );
        })}
      </Box>

      {onToggle && (
        <Box sx={{ height: 46, flexShrink: 0, display: 'grid', placeItems: 'center', borderTop: '1px solid', borderColor: 'divider' }}>
          <IconButton size="small" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} sx={{ color: 'text.secondary' }}>
            {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          </IconButton>
        </Box>
      )}
    </Box>
  );
}

export default function Sidebar({ items, badge, collapsed, onToggleCollapse, mobileOpen, onMobileClose }: SidebarProps) {
  return (
    <>
      <Box
        component="aside"
        sx={{
          display: { xs: 'none', md: 'block' },
          width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_WIDTH,
          flexShrink: 0,
          position: 'sticky',
          top: 0,
          height: '100vh',
          bgcolor: (t) => t.palette.chrome,
          borderRight: '1px solid',
          borderColor: 'divider',
          transition: 'width .2s ease',
          overflow: 'hidden',
        }}
      >
        <SidebarBody items={items} badge={badge} collapsed={collapsed} onToggle={onToggleCollapse} />
      </Box>

      <Drawer
        open={mobileOpen}
        onClose={onMobileClose}
        sx={{ display: { md: 'none' } }}
        slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH, bgcolor: (t) => t.palette.chrome, backgroundImage: 'none' } } }}
      >
        <SidebarBody items={items} badge={badge} collapsed={false} onNavigate={onMobileClose} />
      </Drawer>
    </>
  );
}