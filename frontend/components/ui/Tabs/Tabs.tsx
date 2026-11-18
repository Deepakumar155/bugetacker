'use client';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import { overlay } from '@/lib/ui-colors';

export interface TabItem<T extends string> {
  value: T;
  label: string;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
}

export default function Tabs<T extends string>({ items, value, onChange }: TabsProps<T>) {
  return (
    <Box
      role="tablist"
      sx={{
        p: 0.5,
        display: 'grid',
        gridTemplateColumns: `repeat(${items.length}, 1fr)`,
        gap: 0.5,
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: (t) => overlay(t, 0.03),
      }}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <ButtonBase
            key={item.value}
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.value)}
            sx={{
              py: 1,
              borderRadius: '8px',
              fontSize: 14,
              fontWeight: selected ? 600 : 500,
              color: selected ? 'text.primary' : 'text.secondary',
              bgcolor: (t) => (selected ? overlay(t, 0.1) : 'transparent'),
              '&:hover': { bgcolor: (t) => overlay(t, selected ? 0.1 : 0.05) },
            }}
          >
            {item.label}
          </ButtonBase>
        );
      })}
    </Box>
  );
}