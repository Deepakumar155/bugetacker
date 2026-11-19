'use client';

import { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import { overlay } from '@/lib/ui-colors';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  width?: number;
}

export default function Modal({ open, onClose, title, subtitle, children, width = 640 }: ModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth={false}
      slotProps={{
        paper: {
          sx: {
            maxWidth: width,
            borderRadius: '16px',
            backgroundImage: 'none',
            bgcolor: (t) => (t.palette.mode === 'dark' ? '#1B2539' : '#FFFFFF'),
            border: '1px solid',
            borderColor: 'divider',
          },
        },
      }}
    >
      <Box
        sx={{
          px: 3,
          py: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: 18, fontWeight: 600 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography sx={{ mt: 0.25, fontSize: 13, color: 'text.secondary' }}>{subtitle}</Typography>
          )}
        </Box>
        <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ bgcolor: (t) => overlay(t, 0.06) }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>{children}</Box>
    </Dialog>
  );
}