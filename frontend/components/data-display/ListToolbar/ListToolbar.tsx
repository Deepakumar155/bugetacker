'use client';

import Box from '@mui/material/Box';
import SearchBar from '@/components/data-display/SearchBar/SearchBar';
import Select, { type SelectOption } from '@/components/ui/Select/Select';

export interface ToolbarFilter {
  key: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  width?: number;
}

interface ListToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: ToolbarFilter[];
}

export default function ListToolbar({ search, onSearchChange, searchPlaceholder, filters = [] }: ListToolbarProps) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
      <SearchBar value={search} onChange={onSearchChange} placeholder={searchPlaceholder} />
      {filters.map((f) => (
        <Box key={f.key} sx={{ width: f.width ?? 160 }}>
          <Select dense value={f.value} onChange={f.onChange} options={f.options} />
        </Box>
      ))}
    </Box>
  );
}