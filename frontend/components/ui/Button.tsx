'use client';

import { forwardRef } from 'react';
import MuiButton, { ButtonProps } from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';

export interface AppButtonProps extends ButtonProps {
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, AppButtonProps>(function Button(
  { loading = false, disabled, children, sx, variant = 'contained', ...rest },
  ref,
) {
  return (
    <MuiButton
      ref={ref}
      variant={variant}
      disableElevation
      disabled={disabled || loading}
      sx={[
        { py: 1.5, fontSize: 16, borderRadius: '8px' },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...rest}
    >
      {loading ? <CircularProgress size={24} color="inherit" /> : children}
    </MuiButton>
  );
});

export default Button;