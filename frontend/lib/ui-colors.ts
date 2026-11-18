import { alpha, type Theme } from '@mui/material/styles';

export type Tone = 'indigo' | 'green' | 'blue' | 'amber' | 'red' | 'purple' | 'cyan';

interface ToneColors {
  fg: string;
  bg: string;
}

const TONES: Record<'dark' | 'light', Record<Tone, ToneColors>> = {
  dark: {
    indigo: { fg: '#818CF8', bg: 'rgba(99,102,241,0.18)' },
    green: { fg: '#34D399', bg: 'rgba(16,185,129,0.18)' },
    blue: { fg: '#38BDF8', bg: 'rgba(14,165,233,0.18)' },
    amber: { fg: '#FBBF24', bg: 'rgba(245,158,11,0.18)' },
    red: { fg: '#F87171', bg: 'rgba(239,68,68,0.18)' },
    purple: { fg: '#C084FC', bg: 'rgba(168,85,247,0.18)' },
    cyan: { fg: '#22D3EE', bg: 'rgba(6,182,212,0.18)' },
  },
  light: {
    indigo: { fg: '#4F46E5', bg: 'rgba(99,102,241,0.12)' },
    green: { fg: '#047857', bg: 'rgba(16,185,129,0.14)' },
    blue: { fg: '#0369A1', bg: 'rgba(14,165,233,0.14)' },
    amber: { fg: '#B45309', bg: 'rgba(245,158,11,0.16)' },
    red: { fg: '#B91C1C', bg: 'rgba(239,68,68,0.12)' },
    purple: { fg: '#7E22CE', bg: 'rgba(168,85,247,0.14)' },
    cyan: { fg: '#0E7490', bg: 'rgba(6,182,212,0.14)' },
  },
};

// Current theme mode-ku thagundha icon / chip colors
export function toneOf(theme: Theme, tone: Tone): ToneColors {
  return TONES[theme.palette.mode][tone];
}

// Dark-la veLLai wash, light-la karuppu wash (hover, subtle backgrounds)
export function overlay(theme: Theme, opacity: number): string {
  return alpha(theme.palette.text.primary, opacity);
}