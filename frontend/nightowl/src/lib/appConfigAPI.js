import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';

export async function fetchAppConfig(key) {
  const response = await fetch(`${API_BASE}/api/v1/app-config/${encodeURIComponent(key)}`, { cache: 'no-store' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || 'Unable to load campaign from Supabase.');
  return body.data;
}
