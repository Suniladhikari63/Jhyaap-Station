import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

async function request(path, options = {}) {
  const token = localStorage.getItem('nightowl_admin_token');
  const response = await fetchWithTimeout(`${API_BASE}/api/v1/admin-users${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || 'Could not update team accounts.');
  return body;
}

export const listAdminUsers = () => request('');
export const createAdminUser = (data) => request('', { method: 'POST', body: JSON.stringify(data) });
export const updateAdminUser = (id, data) => request(`/${encodeURIComponent(id)}`, {
  method: 'PATCH',
  body: JSON.stringify(data),
});
