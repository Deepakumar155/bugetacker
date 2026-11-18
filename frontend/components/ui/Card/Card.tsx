import Box, { type BoxProps } from '@mui/material/Box';

export default function Card({ sx, ...rest }: BoxProps) {
  return (
    <Box
      sx={[
        {
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: '16px',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...rest}
    />
  );
}