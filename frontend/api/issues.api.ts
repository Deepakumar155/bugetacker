import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

// ---- Issues ----

export async function getIssues(params?: Record<string, unknown>) {
  const p: Record<string, unknown> = { ...params };
  if (p.page !== undefined && p.limit !== undefined) {
    const page = Number(p.page) || 1;
    const limit = Number(p.limit) || 20;
    p.offset = (page - 1) * limit;
    delete p.page;
  }
  if (p.category && !p.issue_category) {
    p.issue_category = p.category;
    delete p.category;
  }
  for (const key of Object.keys(p)) {
    if (p[key] === undefined || p[key] === '') {
      delete p[key];
    }
  }
  return api.get(ENDPOINTS.issues.list, { params: p });
}

export async function getIssue(id: string) {
  return api.get(ENDPOINTS.issues.detail(id));
}

export async function createIssue(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.issues.list, body);
}

export async function updateIssue(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.issues.detail(id), body);
}

export async function deleteIssue(id: string) {
  return api.delete<unknown>(ENDPOINTS.issues.detail(id));
}

export async function transitionIssue(id: string, body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.issues.transition(id), body);
}

export async function getIssueValidTransitions(id: string) {
  return api.get(ENDPOINTS.issues.validTransitions(id));
}

export async function requestIssueTransitionApproval(id: string, body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.issues.requestApproval(id), body);
}

export async function getIssueApprovals(id: string) {
  return api.get(ENDPOINTS.issues.approvals(id));
}

// ---- Issue Comments ----

export async function getIssueComments(id: string) {
  return api.get(ENDPOINTS.issues.comments(id));
}

export async function addIssueComment(id: string, body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.issues.comments(id), body);
}

export async function updateIssueComment(
  issueId: string,
  commentId: string,
  body: Record<string, unknown>,
) {
  return api.put<unknown>(ENDPOINTS.issues.comment(issueId, commentId), body);
}

export async function deleteIssueComment(issueId: string, commentId: string) {
  return api.delete<unknown>(ENDPOINTS.issues.comment(issueId, commentId));
}

// ---- Issue History ----

export async function getIssueHistory(id: string) {
  return api.get(ENDPOINTS.issues.history(id));
}
