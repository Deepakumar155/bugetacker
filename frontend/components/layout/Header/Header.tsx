'use client';

import { useState } from 'react';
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
import MenuIcon from '@mui/icons-material/Menu';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import { HEADER_HEIGHT } from '@/config/navigation';
import { useColorMode } from '@/providers/DashboardThemeProvider';
import { getInitials } from '@/lib/utils';

interface HeaderProps {
  userName: string;
  userEmail?: string; // NEW
  userRole: string;
  onMenuClick: () => void;
  onLogout: () => void;
  loggingOut?: boolean;
  externalLink?: { label: string; href: string };
}

export default function Header({
  userName,
  userEmail,
  userRole,
  onMenuClick,
  onLogout,
  loggingOut = false,
  externalLink,
}: HeaderProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const { mode, toggleMode } = useColorMode();
  const isDark = mode === 'dark';

  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        height: HEADER_HEIGHT,
        flexShrink: 0,
        px: { xs: 2, md: 4 },
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: (t) => t.palette.chrome,
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <IconButton onClick={onMenuClick} aria-label="Open menu" sx={{ display: { md: 'none' }, color: 'text.secondary' }}>
        <MenuIcon />
      </IconButton>
      <Box sx={{ display: { xs: 'none', md: 'block' } }} />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        {externalLink && (
          <Button
            href={externalLink.href}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<OpenInNewOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{ display: { xs: 'none', sm: 'inline-flex' }, color: 'text.secondary', fontWeight: 500 }}
          >
            {externalLink.label}
          </Button>
        )}

        <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}>
          <IconButton onClick={toggleMode} aria-label="Toggle theme" sx={{ color: 'text.secondary' }}>
            {isDark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
          </IconButton>
        </Tooltip>

        {/* Profile (click -> dropdown) */}
        <ButtonBase
          onClick={(e) => setAnchorEl(e.currentTarget)}
          aria-haspopup="true"
          aria-expanded={Boolean(anchorEl)}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.5, borderRadius: '10px', p: 0.5 }}
        >
          <Avatar sx={{ width: 38, height: 38, bgcolor: '#14B8A6', color: '#fff', fontSize: 14, fontWeight: 600 }}>
            {getInitials(userName)}
          </Avatar>
          <Box sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left' }}>
            <Typography sx={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.3 }}>{userName}</Typography>
            <Typography sx={{ fontSize: 12.5, color: (t) => t.palette.accent, lineHeight: 1.3 }}>{userRole}</Typography>
          </Box>
        </ButtonBase>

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
                minWidth: 280,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                backgroundImage: 'none',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
                '& .MuiList-root': { py: 0 },
              },
            },
          }}
        >
          {/* User info */}
          <Box sx={{ px: 2.5, py: 1.75 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>{userName}</Typography>
            {userEmail && (
              <Typography sx={{ mt: 0.25, fontSize: 13, color: 'text.secondary', wordBreak: 'break-all' }}>
                {userEmail}
              </Typography>
            )}
          </Box>

          <Divider />

          {/* Sign Out */}
          <MenuItem
            disabled={loggingOut}
            onClick={() => {
              setAnchorEl(null);
              onLogout();
            }}
            sx={{
              px: 2.5,
              py: 1.5,
              fontSize: 15,
              color: (t) => (t.palette.mode === 'dark' ? '#FB7185' : '#E11D48'),
              '&:hover': {
                bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(251,113,133,0.10)' : 'rgba(225,29,72,0.08)'),
              },
            }}
          >
            <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}>
              <LogoutOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Sign Out
          </MenuItem>
        </Menu>
      </Box>
    </Box>
  );
}