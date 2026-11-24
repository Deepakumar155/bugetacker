import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

// ---- Test Runs ----

export async function getTestRuns(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.testRuns.list, { params });
}

export async function getTestRun(id: string) {
  return api.get(ENDPOINTS.testRuns.detail(id));
}

export async function createTestRun(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.testRuns.list, body);
}

export async function transitionTestRun(id: string, body: Record<string, unknown>) {
  return api.post(ENDPOINTS.testRuns.transition(id), body);
}

export async function getTestRunSummary(id: string) {
  return api.get(ENDPOINTS.testRuns.summary(id));
}

export async function getTestRunCases(runId: string) {
  return api.get(ENDPOINTS.testRuns.cases(runId));
}

export async function updateTestRunCases(runId: string, testCaseIds: string[]) {
  return api.put(ENDPOINTS.testRuns.cases(runId), { test_case_ids: testCaseIds });
}

export async function getValidWorkflowTransitions(workflowId: string, fromStateId: string) {
  return api.get(ENDPOINTS.workflows.validTransitions(workflowId), {
    params: { from_state_id: fromStateId },
  });
}

// ---- Execution Results ----

export async function getExecutionResults(runId: string) {
  return api.get(ENDPOINTS.testRuns.results(runId));
}

export async function recordExecutionResult(body: Record<string, unknown>) {
  const { test_run_id, ...payload } = body;
  return api.post(ENDPOINTS.testRuns.results(String(test_run_id)), payload);
}

export async function updateExecutionResult(runId: string, resultId: string, body: Record<string, unknown>) {
  return api.put(ENDPOINTS.testRuns.resultDetail(runId, resultId), body);
}
