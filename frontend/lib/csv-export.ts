import { apiClient } from './axios';

export async function downloadCsv(
  url: string,
  filename: string,
  params?: Record<string, unknown>,
): Promise<void> {
  const cleaned: Record<string, unknown> = {};
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') {
        cleaned[k] = v;
      }
    }
  }
  const res = await apiClient.get<Blob>(url, {
    params: Object.keys(cleaned).length > 0 ? cleaned : undefined,
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
