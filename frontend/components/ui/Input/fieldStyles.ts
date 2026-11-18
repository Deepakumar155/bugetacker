import type { SxProps, Theme } from '@mui/material/styles';

// Light (login) and dark (dashboard) rendum support pannum
export const getFieldSx = (dense = false): SxProps<Theme> => ({
  '& .MuiOutlinedInput-root': {
    bgcolor: (t: Theme) => (t.palette.mode === 'dark' ? t.palette.background.default : '#fff'),
    borderRadius: '10px',
    fontSize: dense ? 12 : 12,
    '& fieldset': { borderColor: 'divider' },
    '&:hover fieldset': { borderColor: 'text.secondary' },
  },'& .MuiOutlinedInput-input': { py: dense ? '9px' : '9px' },
});
