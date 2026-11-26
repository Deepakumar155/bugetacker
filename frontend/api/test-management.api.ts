import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

// ---- Test Suites ----

export async function getTestSuites(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.testSuites.list, { params });
}

export async function createTestSuite(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.testSuites.list, body);
}

export async function updateTestSuite(id: string, body: Record<string, unknown>) {
  return api.put(ENDPOINTS.testSuites.detail(id), body);
}

export async function deleteTestSuite(id: string) {
  return api.delete(ENDPOINTS.testSuites.detail(id));
}

// ---- Test Cases ----

export async function getTestCases(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.testCases.list, { params });
}

export async function getTestCase(id: string) {
  return api.get(ENDPOINTS.testCases.detail(id));
}

export async function createTestCase(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.testCases.list, body);
}

export async function updateTestCase(id: string, body: Record<string, unknown>) {
  return api.put(ENDPOINTS.testCases.detail(id), body);
}

export async function deleteTestCase(id: string) {
  return api.delete(ENDPOINTS.testCases.detail(id));
}

export async function transitionTestCase(id: string, body: Record<string, unknown>) {
  return api.post(ENDPOINTS.testCases.transition(id), body);
}

// ---- Test Steps ----

export async function getTestSteps(testCaseId: string) {
  return api.get(ENDPOINTS.testCases.steps(testCaseId));
}

export async function addTestStep(testCaseId: string, body: Record<string, unknown>) {
  return api.post(ENDPOINTS.testCases.steps(testCaseId), body);
}

export async function updateTestStep(
  testCaseId: string,
  stepId: string,
  body: Record<string, unknown>,
) {
  return api.put(`${ENDPOINTS.testCases.steps(testCaseId)}/${stepId}`, body);
}

export async function deleteTestStep(testCaseId: string, stepId: string) {
  return api.delete(`${ENDPOINTS.testCases.steps(testCaseId)}/${stepId}`);
}

export async function reorderTestSteps(testCaseId: string, stepIds: string[]) {
  return api.post(`${ENDPOINTS.testCases.steps(testCaseId)}/reorder`, { step_ids: stepIds });
}
