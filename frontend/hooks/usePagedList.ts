'use client';

import { useState } from 'react';
import { useDebounce } from './useDebounce';

export function usePagedList<F extends Record<string, string>>(initialFilters: F, initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [search, setSearchState] = useState('');
  const [filters, setFilters] = useState<F>(initialFilters);

  const debouncedSearch = useDebounce(search, 400);

  const setSearch = (value: string) => {
    setSearchState(value);
    setPage(1);
  };

  const setFilter = <K extends keyof F>(key: K, value: F[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const setPageSize = (size: number) => {
    setPageSizeState(size);
    setPage(1);
  };

  return { page, setPage, pageSize, setPageSize, search, setSearch, debouncedSearch, filters, setFilter };
}