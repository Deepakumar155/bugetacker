'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createTestSuite, createTestCase, updateTestCase, transitionTestCase } from '@/api/test-management.api';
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testCases.all });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useUpdateTestCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      updateTestCase(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testCases.all });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useTransitionTestCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, transition_id }: { id: string; transition_id: string }) =>
      transitionTestCase(id, { transition_id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testCases.all });
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}
