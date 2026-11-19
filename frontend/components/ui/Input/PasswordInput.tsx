'use client';

import { forwardRef, useState } from 'react';
import IconButton from '@mui/material/IconButton';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import Input, { InputProps } from './Input';

type Props = Omit<InputProps, 'type' | 'startIcon' | 'endAdornment'>;

const PasswordInput = forwardRef<HTMLInputElement, Props>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);

  return (
    <Input
      {...props}
      ref={ref}
      type={visible ? 'text' : 'password'}
      startIcon={<LockOutlinedIcon sx={{ fontSize: 15 }} />}
      endAdornment={
        <IconButton
          edge="end"
          size="small"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible((v) => !v)}
          onMouseDown={(e) => e.preventDefault()}
        >
          {visible ? <VisibilityOffOutlinedIcon sx={{ fontSize: 20 }} /> : <VisibilityOutlinedIcon sx={{ fontSize: 20 }} />}
        </IconButton>
      }
    />
  );
});

export default PasswordInput;