'use client';

import { useId } from 'react';
import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { getFieldSx } from '@/components/ui/Input/fieldStyles';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label?: string;
  placeholder?: string;
  error?: boolean;
  helperText?: string;
  disabled?: boolean;
  dense?: boolean;
  id?: string;
}

export default function Select({
  value,
  onChange,
  options,
  label,
  placeholder = 'Select',
  error,
  helperText,
  disabled,
  dense = false,
  id,
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <Box sx={{ width: '100%' }}>
      {label && (
        <Typography
          component="label"
          htmlFor={selectId}
          sx={{ display: 'block', fontSize: dense ? 12 : 16, color: 'text.primary' }}
        >
          {label}
        </Typography>
      )}
      <TextField
        select
        fullWidth
        id={selectId}
        value={value}
        disabled={disabled}
        error={error}
        helperText={helperText}
        onChange={(e) => onChange(e.target.value)}
        sx={getFieldSx(dense)}
        slotProps={{
          select: {
            displayEmpty: true,
            renderValue: (v: unknown) => {
              const selected = options.find((o) => o.value === String(v));
              return selected ? (
                selected.label
              ) : (
                <Box component="span" sx={{ color: 'text.secondary' }}>
                  {placeholder}
                </Box>
              );
            },
          },
        }}
      >
        {options.map((o) => (
          <MenuItem key={o.value} value={o.value}>
            {o.label}
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}