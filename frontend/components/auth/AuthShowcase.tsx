'use client';

import Image from 'next/image';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/material/styles';
import type { SvgIconComponent } from '@mui/icons-material';

export interface ShowcaseContent {
  headingTop: string;
  headingAccent: string;
  description: string;
  windowLabel: string;
  stats: { value: string; label: string }[];
  rows: { label: string; badge: string }[];
  features: { icon: SvgIconComponent; title: string; hint: string }[];
}

// ---------- Animation ----------
const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const STEP = 0.14; // seconds
const reveal = (index: number) => ({
  opacity: 0,
  animation: `${fadeUp} 0.6s ease-out ${(index * STEP).toFixed(2)}s forwards`,
  '@media (prefers-reduced-motion: reduce)': {
    opacity: 1,
    animation: 'none',
  },
});

export default function AuthShowcase({ content }: { content: ShowcaseContent }) {
  // order: logo(0) > heading(1) > description(2) > card(3) > stats > rows > features
  const statsStart = 4;
  const rowsStart = statsStart + content.stats.length;
  const featuresStart = rowsStart + content.rows.length;

  return (
    <Box
      sx={{
        display: { xs: 'none', md: 'flex' },
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems:'center',
        position: 'relative',
        overflow: 'hidden',
        width: '48%',
        minHeight: '100vh',
        color: '#fff',
        px: { md: 6, lg: '135px' },
        py: 2,
        background: 'linear-gradient(160deg, #0F172A 0%, #1E1B4B 45%, #312E81 100%)',
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          top: -140,
          right: -160,
          width: 520,
          height: 520,
          borderRadius: '50%',
          bgcolor: 'rgba(255,255,255,0.04)',
        }}
      />

      <Box sx={{ position: 'relative', maxWidth: 540 }}>
        <Box sx={{ ...reveal(0) }}>
          <Image src="/images/logo-white.svg" alt="INAI Bug Tracker" width={300} height={51} priority />
        </Box>

        <Typography component="h2" sx={{ mt: 2, fontSize: 30, fontWeight: 600, lineHeight: 1.15, ...reveal(1) }}>
          {content.headingTop}
          <Box component="span" sx={{ display: 'block', color: '#A5B4FC' }}>
            {content.headingAccent}
          </Box>
        </Typography>
        <Typography sx={{ mt: 1.5, fontSize: 15, lineHeight: 1.6, color: 'rgba(226,232,240,0.8)', ...reveal(2) }}>
          {content.description}
        </Typography>

        <Box
          sx={{
            mt: 3,
            p: 2,
            borderRadius: '24px',
            bgcolor: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.10)',
            ...reveal(3),
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            {['#F87171', '#FBBF24', '#34D399'].map((c) => (
              <Box key={c} sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c }} />
            ))}
            <Typography sx={{ ml: 1.5, fontSize: 10, fontWeight: 600, letterSpacing: 0.6, color: 'rgba(226,232,240,0.55)' }}>
              {content.windowLabel}
            </Typography>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
            {content.stats.map((s, i) => (
              <Box
                key={s.label}
                sx={{ py: 2, textAlign: 'center', borderRadius: '12px', bgcolor: 'rgba(255,255,255,0.07)', ...reveal(statsStart + i) }}
              >
                <Typography sx={{ fontSize: 18, fontWeight: 700, color: 'rgba(255,255,255,0.75)' }}>{s.value}</Typography>
                <Typography sx={{ fontSize: 10, color: 'rgba(226,232,240,0.45)' }}>{s.label}</Typography>
              </Box>
            ))}
          </Box>

          <Box sx={{ mt: 1, display: 'grid', gap: 1.25 }}>
            {content.rows.map((r, i) => (
              <Box
                key={r.label}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  px: 2,
                  py: 1.4,
                  borderRadius: '10px',
                  bgcolor: 'rgba(255,255,255,0.07)',
                  ...reveal(rowsStart + i),
                }}
              >
                <Typography sx={{ fontSize: 12, color: 'rgba(255,255,255,0.88)' }}>{r.label}</Typography>
                <Box sx={{ px: 1.25, py: 0.25, borderRadius: '6px', fontSize: 10, fontWeight: 600, color: '#C7D2FE', bgcolor: 'rgba(99,102,241,0.45)' }}>
                  {r.badge}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      <Box sx={{ position: 'relative', display: 'flex', flexDirection:'column', left:-88, mt:2, gap: 1.5, maxWidth: 600, pb: 1 }}>
        {content.features.map(({ icon: Icon, title, hint }, i) => (
          <Box key={title} sx={{ display: 'flex', alignItems: 'center', gap: 2, ...reveal(featuresStart + i) }}>
            <Box sx={{ width: 35, height: 35, display: 'grid', placeItems: 'center', borderRadius: '10px', bgcolor: 'rgba(255,255,255,0.08)' }}>
              <Icon sx={{ fontSize: 15, color: 'rgba(255,255,255,0.8)' }} />
            </Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
              {title}{' '}
              <Box component="span" sx={{ ml: 0.5, fontSize: 12, fontWeight: 400, color: 'rgba(226,232,240,0.5)' }}>
                {hint}
              </Box>
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}