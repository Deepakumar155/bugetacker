'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createTestSuite } from '@/api/test-management.api';
import { createTestCase } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateTestSuite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createTestSuite(body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.testSuites.all }); },
  });
}

export function useCreateTestCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createTestCase(body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.testCases.all }); },
  });
}
