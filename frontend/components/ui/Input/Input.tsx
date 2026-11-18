'use client';

import { forwardRef, ReactNode, useId } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField, { TextFieldProps } from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import { getFieldSx } from './fieldStyles';

export type InputProps = Omit<TextFieldProps, 'variant' | 'label' | 'sx'> & {
  label?: string;
  startIcon?: ReactNode;
  endAdornment?: ReactNode;
  dense?: boolean;
};

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, startIcon, endAdornment, dense = false, id, slotProps, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <Box sx={{ width: '100%'}}>
      {label && (
        <Typography
          component="label"
          htmlFor={inputId}
          sx={{ display: 'block', fontSize: dense ? 10 : 12, color: 'text.primary' }}
        >
          {label}
        </Typography>
      )}
      <TextField
        {...rest}
        id={inputId}
        inputRef={ref}
        variant="outlined"
        fullWidth
        sx={getFieldSx(dense)}
        slotProps={{
          ...slotProps,
          input: {
            startAdornment: startIcon ? (
              <InputAdornment position="start" sx={{ color: 'text.secondary' }}>
                {startIcon}
              </InputAdornment>
            ) : undefined,
            endAdornment: endAdornment ? <InputAdornment position="end">{endAdornment}</InputAdornment> : undefined,
          },
        }}
      />
    </Box>
  );
});

export default Input;