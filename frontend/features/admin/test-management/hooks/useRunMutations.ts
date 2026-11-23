'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createTestRun,
  recordExecutionResult,
  transitionTestRun,
} from '@/api/test-execution.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateTestRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createTestRun(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testRuns.all });
    },
  });
}

export function useRecordExecution() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => recordExecutionResult(body),
    onSuccess: (_, variables) => {
      const runId = String((variables as Record<string, unknown>).test_run_id ?? '');
      if (runId) {
        qc.invalidateQueries({ queryKey: queryKeys.executionResults.list(runId) });
        qc.invalidateQueries({ queryKey: queryKeys.testRuns.detail(runId) });
      }
      qc.invalidateQueries({ queryKey: queryKeys.testRuns.all });
    },
  });
}

export function useTransitionTestRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, transition_id }: { id: string; transition_id: string }) =>
      transitionTestRun(id, { transition_id }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys.testRuns.all });
      qc.invalidateQueries({ queryKey: queryKeys.testRuns.detail(variables.id) });
    },
  });
}
