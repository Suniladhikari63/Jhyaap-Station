import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';
import { getCustomerAccessToken, handleExpiredCustomerSession } from '@/lib/customerAuthSession';

function authHeaders() {
  const token = getCustomerAccessToken();
  if (!token) throw new Error('Sign in to sync your data with Supabase.');
  return { Authorization: `Bearer ${token}` };
}

export async function getCustomerAppData(key) {
  const response = await fetch(`${API_BASE}/api/v1/customers/me/app-data/${encodeURIComponent(key)}`, {
    headers: authHeaders(),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) handleExpiredCustomerSession();
  if (!response.ok) throw new Error(body.detail || `Customer data request failed (${response.status}).`);
  return body;
}

export async function putCustomerAppData(key, data) {
  const response = await fetch(`${API_BASE}/api/v1/customers/me/app-data/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ data }),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401) handleExpiredCustomerSession();
  if (!response.ok) throw new Error(body.detail || `Customer data save failed (${response.status}).`);
  return body.data;
}
