'use client';

import { forwardRef, ReactNode, useId } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField, { TextFieldProps } from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';

export type InputProps = Omit<TextFieldProps, 'variant' | 'label' | 'sx'> & {
  label?: string;
  startIcon?: ReactNode;
  endAdornment?: ReactNode;
};

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, startIcon, endAdornment, id, slotProps, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <Box sx={{ width: '100%' }}>
      {label && (
        <Typography
          component="label"
          htmlFor={inputId}
          sx={{ display: 'block', mb: 1, fontSize: 16, fontWeight: 500, color: 'text.primary' }}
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
        sx={{
          '& .MuiOutlinedInput-root': {
            bgcolor: '#fff',
            borderRadius: '10px',
            fontSize: 16,
            '& fieldset': { borderColor: '#D5DBE5' },
            '&:hover fieldset': { borderColor: '#94A3B8' },
          },
          '& .MuiOutlinedInput-input': { py: '13px' },
        }}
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