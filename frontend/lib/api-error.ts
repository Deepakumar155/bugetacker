import axios from 'axios';

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.';
    const detail = error.response.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) {
      const loc = Array.isArray(detail[0]?.loc) ? detail[0].loc : [];
      const field = loc.length > 0 ? String(loc[loc.length - 1]) : '';
      return field && field !== 'body' ? `${field}: ${detail[0].msg}` : String(detail[0].msg);
    }
    if (error.response.status === 401) return 'Invalid email or password.';
    if (error.response.status === 403) return 'You do not have permission to perform this action.';
    if (error.response.status === 429) return 'Too many attempts. Please wait a moment and try again.';
    return fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}