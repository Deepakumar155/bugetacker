'use client';

import Box from '@mui/material/Box';
import MenuItem from '@mui/material/MenuItem';
import MuiPagination from '@mui/material/Pagination';
import MuiSelect from '@mui/material/Select';
import Typography from '@mui/material/Typography';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
}

export default function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const pageCount = Math.max(Math.ceil(total / pageSize), 1);
  const strong = { color: 'text.primary', fontWeight: 600 };

  return (
    <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
      <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
        Showing <Box component="span" sx={strong}>{from}</Box> to <Box component="span" sx={strong}>{to}</Box> of{' '}
        <Box component="span" sx={strong}>{total}</Box> results
      </Typography>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>Rows:</Typography>
          <MuiSelect
            size="small"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            sx={{ fontSize: 14 }}
          >
            {pageSizeOptions.map((n) => (
              <MenuItem key={n} value={n}>
                {n}
              </MenuItem>
            ))}
          </MuiSelect>
        </Box>
        <MuiPagination count={pageCount} page={page} onChange={(_, p) => onPageChange(p)} shape="rounded" color="primary" />
      </Box>
    </Box>
  );
}