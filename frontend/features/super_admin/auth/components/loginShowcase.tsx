import Image from 'next/image';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import CreditCardOutlinedIcon from '@mui/icons-material/CreditCardOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import type { SvgIconComponent } from '@mui/icons-material';

const STATS = [
  { value: '12', label: 'Tenants' },
  { value: '248', label: 'Users' },
  { value: '4', label: 'Plans' },
];

const TENANTS = ['Inai Technologies', 'Acme Corp', 'TechStart Inc'];

const FEATURES: { icon: SvgIconComponent; title: string; hint: string }[] = [
  { icon: ApartmentOutlinedIcon, title: 'Multi-Tenant Management', hint: 'Full control' },
  { icon: CreditCardOutlinedIcon, title: 'Plan Configuration', hint: 'Pricing & features' },
  { icon: ShieldOutlinedIcon, title: 'Platform Security', hint: 'Access control' },
];

export default function LoginShowcase() {
  return (
    <Box
      sx={{
        display: { xs: 'none', md: 'flex' },
        flexDirection: 'column',
        justifyContent: 'space-between',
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
        <Image src="/images/logo-white.svg" alt="INAI Bug tracer" width={235} height={51} priority />

        <Typography component="h2" sx={{ mt: 7, fontSize: 40, fontWeight: 700, lineHeight: 1.15 }}>
          Platform
          <Box component="span" sx={{ display: 'block', color: '#A5B4FC' }}>
            Administration.
          </Box>
        </Typography>
        <Typography sx={{ mt: 2.5, fontSize: 20, lineHeight: 1.6, color: 'rgba(226,232,240,0.8)' }}>
          Manage tenants, configure plans, and oversee the entire INAI Sapiens platform from here.
        </Typography>

        <Box
          sx={{
            mt: 6,
            p: 3,
            borderRadius: '24px',
            bgcolor: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.10)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2.5 }}>
            {['#F87171', '#FBBF24', '#34D399'].map((c) => (
              <Box key={c} sx={{ width: 13, height: 13, borderRadius: '50%', bgcolor: c }} />
            ))}
            <Typography sx={{ ml: 1.5, fontSize: 12.5, fontWeight: 600, letterSpacing: 0.6, color: 'rgba(226,232,240,0.55)' }}>
              PLATFORM ADMIN
            </Typography>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
            {STATS.map((s) => (
              <Box key={s.label} sx={{ py: 2, textAlign: 'center', borderRadius: '12px', bgcolor: 'rgba(255,255,255,0.07)' }}>
                <Typography sx={{ fontSize: 24, fontWeight: 700, color: 'rgba(255,255,255,0.75)' }}>{s.value}</Typography>
                <Typography sx={{ fontSize: 13, color: 'rgba(226,232,240,0.45)' }}>{s.label}</Typography>
              </Box>
            ))}
          </Box>

          <Box sx={{ mt: 2, display: 'grid', gap: 1.25 }}>
            {TENANTS.map((t) => (
              <Box
                key={t}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  px: 2,
                  py: 1.4,
                  borderRadius: '10px',
                  bgcolor: 'rgba(255,255,255,0.07)',
                }}
              >
                <Typography sx={{ fontSize: 15, color: 'rgba(255,255,255,0.88)' }}>{t}</Typography>
                <Box sx={{ px: 1.25, py: 0.25, borderRadius: '6px', fontSize: 12, fontWeight: 600, color: '#C7D2FE', bgcolor: 'rgba(99,102,241,0.45)' }}>
                  Active
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      <Box sx={{ position: 'relative', display: 'grid', gap: 1.5, maxWidth: 540, pb: 1 }}>
        {FEATURES.map(({ icon: Icon, title, hint }) => (
          <Box key={title} sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                display: 'grid',
                placeItems: 'center',
                borderRadius: '10px',
                bgcolor: 'rgba(255,255,255,0.08)',
              }}
            >
              <Icon sx={{ fontSize: 20, color: 'rgba(255,255,255,0.8)' }} />
            </Box>
            <Typography sx={{ fontSize: 17, fontWeight: 600 }}>
              {title}{' '}
              <Box component="span" sx={{ ml: 0.5, fontSize: 14.5, fontWeight: 400, color: 'rgba(226,232,240,0.5)' }}>
                {hint}
              </Box>
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}