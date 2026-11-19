'use client';

import { forwardRef, useId, useState } from 'react';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import MuiButton from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import Input, { type InputProps } from '@/components/ui/Input/Input';
    import { generatePassword } from '@/lib/utils';

type Props = Omit<InputProps, 'type' | 'label' | 'endAdornment' | 'startIcon'> & {
  label: string;
  // Generate click pannina random password-a form-ku kudukkum (setValue inga call pannunga)
  onGenerate: (password: string) => void;
};

// "Label + Generate button + password input + show/hide eye". react-hook-form register-oda work aagum.
const GeneratedPasswordField = forwardRef<HTMLInputElement, Props>(function GeneratedPasswordField(
  { label, onGenerate, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [show, setShow] = useState(false);

  const handleGenerate = () => {
    setShow(true);
    onGenerate(generatePassword());
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography component="label" htmlFor={inputId} sx={{ fontSize: 12, fontWeight: 500 }}>
          {label}
        </Typography>
        <MuiButton
          size="small"
          variant="text"
          onClick={handleGenerate}
          startIcon={<AutoAwesomeOutlinedIcon sx={{ fontSize: 16 }} />}
          sx={{ fontSize: 13 }}
        >
          Generate
        </MuiButton>
      </Box>
      <Input
        {...rest}
        id={inputId}
        ref={ref}
        dense
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        endAdornment={
          <IconButton
            edge="end"
            size="small"
            aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => setShow((v) => !v)}
            onMouseDown={(e) => e.preventDefault()}
          >
            {show ? <VisibilityOffOutlinedIcon sx={{ fontSize: 18 }} /> : <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />}
          </IconButton>
        }
      />
    </Box>
  );
});

export default GeneratedPasswordField;