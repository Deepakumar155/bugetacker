'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

export type ColorMode = 'light' | 'dark';

const STORAGE_KEY = 'dashboard_color_mode';

// Custom theme colors (sidebar/header background, active menu color)
declare module '@mui/material/styles' {
  interface Palette {
    chrome: string;
    accent: string;
  }
  interface PaletteOptions {
    chrome?: string;
    accent?: string;
  }
}

function buildTheme(mode: ColorMode) {
  const dark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#0EA5E9' : '#0284C7' },
      success: { main: '#10B981' },
      background: dark ? { default: '#0A0F1E', paper: '#141C2F' } : { default: '#F1F5F9', paper: '#FFFFFF' },
      divider: dark ? '#242E4A' : '#E2E8F0',
      text: dark ? { primary: '#F1F5F9', secondary: '#94A3B8' } : { primary: '#0F172A', secondary: '#64748B' },
      chrome: dark ? '#0D1425' : '#FFFFFF',
      accent: dark ? '#818CF8' : '#4F46E5',
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: 'var(--font-inter), Inter, Arial, sans-serif',
      button: { textTransform: 'none', fontWeight: 600 },
    },
  });
}

interface ColorModeContextValue {
  mode: ColorMode;
  toggleMode: () => void;
}

const ColorModeContext = createContext<ColorModeContextValue>({ mode: 'dark', toggleMode: () => undefined });

export const useColorMode = () => useContext(ColorModeContext);

export default function DashboardThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ColorMode>('dark');

  // Save pannina mode-a load pannum
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') setMode(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleMode = useCallback(() => {
    const next: ColorMode = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const theme = useMemo(() => buildTheme(mode), [mode]);
  const value = useMemo(() => ({ mode, toggleMode }), [mode, toggleMode]);

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}