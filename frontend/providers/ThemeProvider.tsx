'use client';

import { ReactNode } from 'react';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

const theme = createTheme({
 palette: {
  primary: { main: '#03A9F4', dark: '#0288D1', contrastText: '#ffffff' },
  background: { default: '#F8FAFC' },
  text: { primary: '#0F172A', secondary: '#475569' },
  divider: '#D5DBE5',
}, 
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: 'var(--font-inter), Inter, Arial, sans-serif',
    button: { textTransform: 'none', fontWeight: 600 },
  },
});

export default function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <AppRouterCacheProvider>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </MuiThemeProvider>
    </AppRouterCacheProvider>
  );
}