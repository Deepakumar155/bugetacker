'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Avatar from '@mui/material/Avatar';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ButtonBase from '@mui/material/ButtonBase';
import { alpha, useTheme } from '@mui/material/styles';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchIcon from '@mui/icons-material/Search';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import {
  HEADER_HEIGHT,
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_WIDTH,
  type NavItem,
  type HubType,
} from '@/config/navigation';
import { getInitials } from '@/lib/utils';

const FAVORITES_STORAGE_PREFIX = 'inai_sidebar_favorites:';

interface SidebarProps {
  items: NavItem[];
  badge: string; // "PLATFORM ADMIN" / "TENANT ADMIN"
  showAdminHub?: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
  userName?: string;
  userEmail?: string;
  favoritesKey?: string;
  onLogout?: () => void;
}

interface BodyProps {
  items: NavItem[];
  badge: string;
  showAdminHub?: boolean;
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  userName?: string;
  userEmail?: string;
  favorites: string[];
  favoritesReady: boolean;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onLogout?: () => void;
}

function SidebarBody({
  items,
  badge,
  showAdminHub = true,
  collapsed,
  onToggle,
  onNavigate,
  userName = '',
  userEmail = '',
  favorites,
  favoritesReady,
  onToggleFavorite,
  onLogout,
}: BodyProps) {
  const pathname = usePathname();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [activeHub, setActiveHub] = useState<HubType>('all');
  const [filterText, setFilterText] = useState('');
  const [isEditingFavorites, setIsEditingFavorites] = useState(false);

  const [userMenuAnchor, setUserMenuAnchor] = useState<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const availableHubs: HubType[] = showAdminHub ? ['all', 'my_hub', 'admin'] : ['all', 'my_hub'];
  const effectiveHub: HubType = !showAdminHub && activeHub === 'admin' ? 'all' : activeHub;

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Filter items by active hub and filter query
  const filteredItems = useMemo(() => {
    let result = items;

    // Filter by hub
    if (effectiveHub !== 'all') {
      result = result.filter((item) => item.hubs?.includes(effectiveHub));
    }

    // Filter by search text
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      result = result.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
    }

    return result;
  }, [items, effectiveHub, filterText]);

  // Group items by category
  const groupedCategories = useMemo(() => {
    const map = new Map<string, NavItem[]>();
    for (const item of filteredItems) {
      const cat = item.category || 'MAIN';
      if (!map.has(cat)) {
        map.set(cat, []);
      }
      map.get(cat)!.push(item);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  // Pinned favorites
  const favoriteItems = useMemo(() => {
    return items.filter((item) => favorites.includes(item.id));
  }, [items, favorites]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', userSelect: 'none' }}>
      {/* 1. BRAND HEADER */}
      <Box
        sx={{
          height: HEADER_HEIGHT,
          flexShrink: 0,
          px: collapsed ? 1.5 : 2.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {collapsed ? (
          <Box
            onClick={onToggle}
            sx={{
              width: 38,
              height: 38,
              display: 'grid',
              placeItems: 'center',
              borderRadius: '10px',
              bgcolor: (t) => alpha(t.palette.primary.main, 0.12),
              color: 'primary.main',
              fontWeight: 800,
              fontSize: 18,
              cursor: 'pointer',
            }}
          >
            I
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Box
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: '9px',
                  background: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 50%, #EC4899 100%)',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 16,
                  boxShadow: '0 2px 8px rgba(99, 102, 241, 0.35)',
                }}
              >
                ∞
              </Box>
              <Typography
                sx={{
                  fontSize: 18,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: isDark ? '#F1F5F9' : '#0F172A',
                }}
              >
                inai{' '}
                <Box
                  component="span"
                  sx={{
                    color: '#F97316',
                    fontWeight: 700,
                  }}
                >
                  Bug
                </Box>
              </Typography>
            </Box>

            {onToggle && (
              <IconButton
                size="small"
                onClick={onToggle}
                sx={{
                  color: 'text.secondary',
                  p: 0.5,
                  borderRadius: '7px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)'),
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <ChevronLeftIcon sx={{ fontSize: 18 }} />
              </IconButton>
            )}
          </>
        )}
      </Box>

      {/* 2. PILL SEGMENTED SWITCHER (All | My Hub | Admin) */}
      {!collapsed && (
        <Box sx={{ px: 2, pt: 1.75, pb: 1 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: showAdminHub ? '1fr 1.2fr 1fr' : '1fr 1fr',
              p: 0.5,
              borderRadius: '10px',
              bgcolor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
              border: '1px solid',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            }}
          >
            {availableHubs.map((hub) => {
              const active = effectiveHub === hub;
              const label = hub === 'all' ? 'All' : hub === 'my_hub' ? 'My Hub' : 'Admin';
              return (
                <ButtonBase
                  key={hub}
                  onClick={() => setActiveHub(hub)}
                  sx={{
                    py: 0.7,
                    borderRadius: '8px',
                    fontSize: 12,
                    fontWeight: active ? 700 : 500,
                    color: active
                      ? isDark
                        ? '#FFFFFF'
                        : '#0F172A'
                      : isDark
                      ? '#94A3B8'
                      : '#64748B',
                    bgcolor: active
                      ? isDark
                        ? '#334155'
                        : '#FFFFFF'
                      : 'transparent',
                    boxShadow: active
                      ? isDark
                        ? '0 2px 6px rgba(0,0,0,0.4)'
                        : '0 2px 6px rgba(0,0,0,0.08)'
                      : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {label}
                </ButtonBase>
              );
            })}
          </Box>
        </Box>
      )}

      {/* 3. SEARCH FILTER INPUT */}
      {!collapsed && (
        <Box sx={{ px: 2, py: 1 }}>
          <TextField
            inputRef={searchInputRef}
            size="small"
            fullWidth
            placeholder="Filter menu... [/]"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
                endAdornment: filterText ? (
                  <InputAdornment position="end">
                    <Box
                      component="span"
                      onClick={() => setFilterText('')}
                      sx={{ fontSize: 13, cursor: 'pointer', color: 'text.secondary', fontWeight: 600 }}
                    >
                      ×
                    </Box>
                  </InputAdornment>
                ) : (
                  <InputAdornment position="end">
                    <Box
                      component="span"
                      sx={{
                        fontSize: 10,
                        fontWeight: 600,
                        px: 0.6,
                        py: 0.2,
                        borderRadius: '4px',
                        bgcolor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                        color: 'text.secondary',
                      }}
                    >
                      /
                    </Box>
                  </InputAdornment>
                ),
              },
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                height: 36,
                fontSize: 12.5,
                borderRadius: '8px',
                bgcolor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC',
                '& fieldset': {
                  borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0',
                },
              },
            }}
          />
        </Box>
      )}

      {/* 4. SCROLLABLE NAVIGATION LIST */}
      <Box
        component="nav"
        sx={{
          flex: 1,
          px: collapsed ? 1 : 1.75,
          py: 1,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        {/* FAVORITES SECTION */}
        {!collapsed && !filterText && favoritesReady && (
          <Box>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 1,
                mb: 0.75,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <StarIcon sx={{ fontSize: 13, color: '#F59E0B' }} />
                <Typography
                  sx={{
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                  }}
                >
                  Favorites
                </Typography>
              </Box>
              <Typography
                onClick={() => setIsEditingFavorites(!isEditingFavorites)}
                sx={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: isEditingFavorites ? 'primary.main' : 'text.disabled',
                  cursor: 'pointer',
                  '&:hover': { color: 'primary.main' },
                }}
              >
                {isEditingFavorites ? 'Done' : 'Edit'}
              </Typography>
            </Box>

            {favoriteItems.length > 0 ? (
              <Box sx={{ display: 'grid', gap: 0.5 }}>
                {favoriteItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Box
                      key={`fav-${item.id}`}
                      component={Link}
                      href={item.href}
                      onClick={onNavigate}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        height: 38,
                        px: 1.25,
                        borderRadius: '8px',
                        textDecoration: 'none',
                        bgcolor: active
                          ? isDark
                            ? 'rgba(14, 165, 233, 0.18)'
                            : '#E0F2FE'
                          : 'transparent',
                        color: active
                          ? isDark
                            ? '#38BDF8'
                            : '#0284C7'
                          : 'text.primary',
                        border: '1px solid',
                        borderColor: active
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.35)'
                            : 'rgba(2, 132, 199, 0.25)'
                          : 'transparent',
                        '&:hover': {
                          bgcolor: active
                            ? isDark
                              ? 'rgba(14, 165, 233, 0.22)'
                              : '#BAE6FD'
                            : 'action.hover',
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <Icon sx={{ fontSize: 17, color: active ? 'inherit' : 'text.secondary' }} />
                        <Typography sx={{ fontSize: 13, fontWeight: active ? 600 : 500, color: 'inherit' }}>
                          {item.label}
                        </Typography>
                      </Box>
                      <Box
                        component="span"
                        aria-label="Remove from favorites"
                        title="Remove from favorites"
                        onClick={(e) => onToggleFavorite(item.id, e)}
                        sx={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          color: '#F59E0B',
                          cursor: 'pointer',
                          opacity: isEditingFavorites ? 1 : 0.85,
                          transition: 'opacity 0.15s ease, transform 0.15s ease',
                          '&:hover': { opacity: 1, transform: 'scale(1.15)' },
                        }}
                      >
                        <StarIcon sx={{ fontSize: 15 }} />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            ) : (
              <Typography
                sx={{
                  px: 1.25,
                  py: 0.5,
                  fontSize: 11.5,
                  color: 'text.disabled',
                }}
              >
                {isEditingFavorites
                  ? 'Click the star on any menu item below to pin it.'
                  : 'No favorites pinned. Click Edit to add.'}
              </Typography>
            )}
          </Box>
        )}

        {/* CATEGORIZED SECTIONS */}
        {groupedCategories.map(([category, itemsList]) => (
          <Box key={category}>
            {!collapsed && (
              <Typography
                sx={{
                  px: 1,
                  mb: 0.75,
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.05em',
                  color: 'text.secondary',
                  textTransform: 'uppercase',
                }}
              >
                {category}
              </Typography>
            )}

            <Box sx={{ display: 'grid', gap: 0.5 }}>
              {itemsList.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const isFav = favorites.includes(item.id);

                return (
                  <Tooltip key={item.id} title={collapsed ? item.label : ''} placement="right">
                    <Box
                      component={Link}
                      href={item.href}
                      onClick={onNavigate}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: collapsed ? 'center' : 'space-between',
                        height: 38,
                        px: collapsed ? 0 : 1.25,
                        borderRadius: '8px',
                        textDecoration: 'none',
                        bgcolor: active
                          ? isDark
                            ? 'rgba(14, 165, 233, 0.18)'
                            : '#E0F2FE'
                          : 'transparent',
                        color: active
                          ? isDark
                            ? '#38BDF8'
                            : '#0284C7'
                          : 'text.primary',
                        border: '1px solid',
                        borderColor: active
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.35)'
                            : 'rgba(2, 132, 199, 0.25)'
                          : 'transparent',
                        transition: 'all 0.15s ease',
                        '&:hover': {
                          bgcolor: active
                            ? isDark
                              ? 'rgba(14, 165, 233, 0.22)'
                              : '#BAE6FD'
                            : 'action.hover',
                          '& .sidebar-fav-add-star': {
                            opacity: isEditingFavorites ? 0.85 : 0.75,
                          },
                          '& .sidebar-fav-add-star:hover': {
                            opacity: 1,
                          },
                        },
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <Icon sx={{ fontSize: 18, color: active ? 'inherit' : 'text.secondary' }} />
                        {!collapsed && (
                          <Typography sx={{ fontSize: 13, fontWeight: active ? 600 : 500, color: 'inherit' }}>
                            {item.label}
                          </Typography>
                        )}
                      </Box>

                      {!collapsed && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          {isFav ? (
                            <Box
                              component="span"
                              aria-label="Remove from favorites"
                              title="Remove from favorites"
                              onClick={(e) => onToggleFavorite(item.id, e)}
                              sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                color: '#F59E0B',
                                cursor: 'pointer',
                                transition: 'transform 0.15s ease',
                                '&:hover': { transform: 'scale(1.2)' },
                              }}
                            >
                              <StarIcon sx={{ fontSize: 14 }} />
                            </Box>
                          ) : (
                            <Box
                              component="span"
                              className="sidebar-fav-add-star"
                              aria-label="Add to favorites"
                              title="Add to favorites"
                              onClick={(e) => onToggleFavorite(item.id, e)}
                              sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                color: 'text.disabled',
                                cursor: 'pointer',
                                opacity: isEditingFavorites ? 0.85 : 0,
                                transition: 'opacity 0.15s ease, transform 0.15s ease, color 0.15s ease',
                                '&:hover': { color: '#F59E0B', opacity: 1, transform: 'scale(1.2)' },
                              }}
                            >
                              <StarBorderIcon sx={{ fontSize: 14 }} />
                            </Box>
                          )}
                          <ChevronRightIcon
                            sx={{
                              fontSize: 16,
                              color: active ? 'inherit' : 'text.disabled',
                              opacity: 0.6,
                            }}
                          />
                        </Box>
                      )}
                    </Box>
                  </Tooltip>
                );
              })}
            </Box>
          </Box>
        ))}
      </Box>

      {/* 5. USER PROFILE BAR (Bottom of Sidebar) */}
      <Box
        sx={{
          p: collapsed ? 1 : 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
          bgcolor: isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)',
        }}
      >
        <ButtonBase
          onClick={(e) => setUserMenuAnchor(e.currentTarget)}
          sx={{
            width: '100%',
            p: 1,
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            gap: 1.25,
            textAlign: 'left',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Avatar
              sx={{
                width: 34,
                height: 34,
                bgcolor: '#F59E0B',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 12.5,
              }}
            >
              {getInitials(userName)}
            </Avatar>

            {!collapsed && (
              <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
                <Typography
                  noWrap
                  sx={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'text.primary',
                    lineHeight: 1.2,
                  }}
                >
                  {userName}
                </Typography>
                <Typography
                  noWrap
                  sx={{
                    fontSize: 11,
                    color: 'text.secondary',
                    lineHeight: 1.2,
                    mt: 0.25,
                  }}
                >
                  {userEmail}
                </Typography>
              </Box>
            )}
          </Box>

          {!collapsed && (
            <KeyboardArrowDownIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          )}
        </ButtonBase>

        {/* User Menu */}
        <Menu
          anchorEl={userMenuAnchor}
          open={Boolean(userMenuAnchor)}
          onClose={() => setUserMenuAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          slotProps={{
            paper: {
              sx: {
                minWidth: 220,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
              },
            },
          }}
        >
          <Box sx={{ px: 2, py: 1.25 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{userName}</Typography>
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{badge}</Typography>
          </Box>
          <MenuItem
            onClick={() => {
              setUserMenuAnchor(null);
            }}
          >
            <ListItemIcon>
              <PersonOutlinedIcon fontSize="small" />
            </ListItemIcon>
            My Profile
          </MenuItem>
          {onLogout && (
            <MenuItem
              onClick={() => {
                setUserMenuAnchor(null);
                onLogout();
              }}
              sx={{ color: 'error.main' }}
            >
              <ListItemIcon sx={{ color: 'error.main' }}>
                <LogoutOutlinedIcon fontSize="small" />
              </ListItemIcon>
              Sign Out
            </MenuItem>
          )}
        </Menu>
      </Box>
    </Box>
  );
}

export default function Sidebar({
  items,
  badge,
  showAdminHub = true,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileClose,
  userName,
  userEmail,
  favoritesKey,
  onLogout,
}: SidebarProps) {
  const normalizedEmail = userEmail?.trim().toLowerCase();
  const storageKey = favoritesKey
    ? `${FAVORITES_STORAGE_PREFIX}${favoritesKey}`
    : normalizedEmail
      ? `${FAVORITES_STORAGE_PREFIX}${badge.toLowerCase()}:${normalizedEmail}`
      : null;

  const defaultFavoriteIds = useMemo(
    () => items.filter((i) => i.defaultFavorite).map((i) => i.id),
    [items]
  );
  const defaultFavoritesSignature = useMemo(
    () => JSON.stringify(defaultFavoriteIds),
    [defaultFavoriteIds]
  );
  const hasItems = items.length > 0;

  const [favorites, setFavorites] = useState<string[] | null>(null);

  useEffect(() => {
    if (!storageKey || !hasItems) return;

    const loadFavorites = () => {
      const defaults: string[] = JSON.parse(defaultFavoritesSignature);
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (
            Array.isArray(parsed) &&
            parsed.every((id): id is string => typeof id === 'string')
          ) {
            setFavorites(parsed);
            return;
          }
        }
      } catch {
        // Ignore storage/parse failures and fall back to defaults
      }
      setFavorites(defaults);
    };

    loadFavorites();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === storageKey) {
        loadFavorites();
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [storageKey, defaultFavoritesSignature, hasItems]);

  const handleToggleFavorite = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const base = favorites ?? defaultFavoriteIds;
    const next = base.includes(id)
      ? base.filter((item) => item !== id)
      : [...base, id];

    setFavorites(next);

    if (storageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota/access errors
      }
    }
  };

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
          zIndex: 100,
        }}
      >
        <SidebarBody
          items={items}
          badge={badge}
          showAdminHub={showAdminHub}
          collapsed={collapsed}
          onToggle={onToggleCollapse}
          userName={userName}
          userEmail={userEmail}
          favorites={favorites ?? []}
          favoritesReady={favorites !== null}
          onToggleFavorite={handleToggleFavorite}
          onLogout={onLogout}
        />
      </Box>

      <Drawer
        open={mobileOpen}
        onClose={onMobileClose}
        sx={{ display: { md: 'none' } }}
        slotProps={{
          paper: {
            sx: {
              width: SIDEBAR_WIDTH,
              bgcolor: (t) => t.palette.chrome,
              backgroundImage: 'none',
            },
          },
        }}
      >
        <SidebarBody
          items={items}
          badge={badge}
          showAdminHub={showAdminHub}
          collapsed={false}
          onNavigate={onMobileClose}
          userName={userName}
          userEmail={userEmail}
          favorites={favorites ?? []}
          favoritesReady={favorites !== null}
          onToggleFavorite={handleToggleFavorite}
          onLogout={onLogout}
        />
      </Drawer>
    </>
  );
}
